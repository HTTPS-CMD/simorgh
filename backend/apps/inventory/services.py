"""Every quantity change goes through _apply, which writes the balance and its StockMovement together."""
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction

from apps.accounting import services as accounting
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.numbering import next_number
from apps.products.models import Product

from .models import Inventory, InventoryAdjustment, StockMovement, StockReservation, Warehouse

T = StockMovement.Type


def default_warehouse():
    warehouse = Warehouse.objects.filter(is_active=True).order_by("-is_default", "id").first()
    if warehouse is None:
        raise BusinessError("ابتدا یک انبار فعال تعریف کنید.")
    return warehouse


def _lock(product, warehouse):
    Inventory.objects.get_or_create(product=product, warehouse=warehouse)
    return Inventory.objects.select_for_update().get(product=product, warehouse=warehouse)


def lock_products(product_ids):
    """Locks every balance row of these products in one fixed order. Call it before anything else takes a document number,
    because a receipt also locks its balance row first and the journal number second."""
    return list(Inventory.objects.select_for_update().filter(product_id__in=list(product_ids)).order_by("product_id", "id"))


def _apply(inv, kind, *, physical=0, reserved=0, user=None, reference="", order=None, description="", unit_cost=None):
    if inv.physical + physical < 0 or inv.reserved + reserved < 0 or inv.reserved + reserved > inv.physical + physical:
        raise ConflictError(f"موجودی «{inv.product.name}» برای این عملیات کافی نیست.", "insufficient_stock")
    inv.physical += physical
    inv.reserved += reserved
    inv.save()
    return StockMovement.objects.create(
        product=inv.product, warehouse=inv.warehouse, movement_type=kind, quantity=physical or reserved,
        physical_after=inv.physical, reserved_after=inv.reserved, unit_cost=inv.average_cost if unit_cost is None else unit_cost,
        reference=reference, order=order, employee=user, description=description[:300])


def _rial(amount):
    return Decimal(amount).quantize(Decimal(1), ROUND_HALF_UP)


def _add_at_cost(inv, quantity, cost):
    """Moving weighted average."""
    total = inv.physical + quantity
    if total:
        inv.average_cost = (inv.average_cost * inv.physical + Decimal(cost) * quantity) / total
        inv.average_cost = inv.average_cost.quantize(Decimal("0.0001"))


@transaction.atomic
def receive(product, warehouse, quantity, *, user, unit_cost=None, description="", reference=""):
    if quantity <= 0:
        raise BusinessError("تعداد باید بزرگ‌تر از صفر باشد.")
    inv = _lock(product, warehouse)
    cost = inv.average_cost if unit_cost is None else Decimal(unit_cost)
    _add_at_cost(inv, quantity, cost)
    number = next_number("REC")
    movement = _apply(inv, T.RECEIPT, physical=quantity, user=user, reference=reference or number, description=description, unit_cost=cost)
    accounting.post_entry("inventory_receipt", f"ورود کالا {product.sku}", [
        ("1105", _rial(cost * quantity), 0, None), ("2102", 0, _rial(cost * quantity), None)],
        source_key=f"stock-movement:{movement.pk}", reference=movement.reference, user=user)
    audit("inventory.receipt", movement, new={"sku": product.sku, "quantity": quantity, "physical": inv.physical}, user=user)
    return movement


@transaction.atomic
def issue(product, warehouse, quantity, *, user, description):
    if quantity <= 0:
        raise BusinessError("تعداد باید بزرگ‌تر از صفر باشد.")
    if not description:
        raise BusinessError("دلیل خروج را بنویسید.", fields={"description": ["الزامی است."]})
    inv = _lock(product, warehouse)
    movement = _apply(inv, T.ISSUE, physical=-quantity, user=user, reference=next_number("ISS"), description=description)
    _post_variance(movement, -quantity, user)
    audit("inventory.issue", movement, new={"sku": product.sku, "quantity": -quantity, "physical": inv.physical}, user=user)
    return movement


def _post_variance(movement, delta, user):
    amount = _rial(movement.unit_cost * abs(delta))
    lines = [("1105", amount, 0, None), ("5102", 0, amount, None)] if delta > 0 else [("5102", amount, 0, None), ("1105", 0, amount, None)]
    accounting.post_entry("inventory_adjustment", f"{movement.get_movement_type_display()} {movement.product.sku}", lines,
                          source_key=f"stock-movement:{movement.pk}", reference=movement.reference, user=user)


@transaction.atomic
def adjust(product, warehouse, new_quantity, *, user, reason, kind=T.ADJUSTMENT):
    if not reason:
        raise BusinessError("دلیل اصلاح موجودی الزامی است.", fields={"reason": ["الزامی است."]})
    inv = _lock(product, warehouse)
    before, delta = inv.physical, new_quantity - inv.physical
    if delta == 0:
        raise BusinessError("مقدار جدید با موجودی فعلی یکسان است.")
    if new_quantity < inv.reserved:
        raise ConflictError(f"موجودی نمی‌تواند کمتر از مقدار رزروشده ({inv.reserved}) شود.", "insufficient_stock")
    number = next_number("ADJ")
    movement = _apply(inv, kind, physical=delta, user=user, reference=number, description=reason)
    if user is not None:
        InventoryAdjustment.objects.create(number=number, inventory=inv, quantity_before=before, quantity_after=new_quantity, reason=reason, user=user)
    _post_variance(movement, delta, user)
    audit("inventory.adjust", inv, old={"physical": before}, new={"physical": new_quantity}, summary=reason, user=user)
    return movement


@transaction.atomic
def update_limits(inv, *, safety_stock, low_stock_threshold):
    inv = Inventory.objects.select_for_update().get(pk=inv.pk)
    old = {"safety_stock": inv.safety_stock, "low_stock_threshold": inv.low_stock_threshold}
    inv.safety_stock, inv.low_stock_threshold = safety_stock, low_stock_threshold
    inv.save()
    audit("inventory.limits", inv, old=old, new={"safety_stock": safety_stock, "low_stock_threshold": low_stock_threshold})
    return inv


# ------------------------------------------------------------ reservations
@transaction.atomic
def reserve(order, wanted: dict, *, user):
    """wanted: {product_id: quantity}. Rows are locked in one fixed order so parallel approvals cannot deadlock or oversell."""
    rows = list(Inventory.objects.select_for_update(of=("self",)).select_related("product", "warehouse")
                .filter(product_id__in=wanted, warehouse__is_active=True).order_by("product_id", "id"))
    shortages = []
    # Goods sold from a supplier's list have no counted stock, so there is nothing to reserve.
    listed = {p.pk: p for p in Product.objects.filter(pk__in=wanted).exclude(supply=Product.Supply.STOCK)}
    for product_id, quantity in wanted.items():
        if product_id in listed:
            if problem := listed[product_id].shortage(quantity):
                shortages.append(f"{listed[product_id].name} ({problem})")
            continue
        mine = sorted((r for r in rows if r.product_id == product_id), key=lambda r: (not r.warehouse.is_default, r.pk))
        if sum(r.available for r in mine) < quantity:
            name = mine[0].product.name if mine else order.items.get(product_id=product_id).name
            shortages.append(f"{name} (قابل فروش: {sum(r.available for r in mine)}، درخواست: {quantity})")
            continue
        left = quantity
        for inv in mine:
            take = min(left, inv.available)
            if take:
                _apply(inv, T.RESERVE, reserved=take, user=user, reference=order.number, order=order)
                StockReservation.objects.create(order=order, product_id=product_id, warehouse=inv.warehouse, quantity=take)
                left -= take
    if shortages:
        raise ConflictError("موجودی کافی نیست: " + "؛ ".join(shortages), "insufficient_stock")


@transaction.atomic
def release(order, *, user, quantities: dict | None = None):
    """Release everything, or only the given quantity per product."""
    rows = list(StockReservation.objects.select_for_update().filter(order=order, status="active").order_by("product_id", "-id"))
    lock_products({r.product_id for r in rows})
    for row in rows:
        take = row.quantity if quantities is None else min(row.quantity, quantities.get(row.product_id, 0))
        if not take:
            continue
        _apply(_lock(row.product, row.warehouse), T.RELEASE, reserved=-take, user=user, reference=order.number, order=order)
        if quantities is not None:
            quantities[row.product_id] -= take
        if take == row.quantity:
            row.status = StockReservation.Status.RELEASED
        else:
            row.quantity -= take
        row.save()


@transaction.atomic
def consume(order, *, user):
    """Turn active reservations into a real stock exit. Safe to call twice."""
    cost_total = Decimal(0)
    rows = list(StockReservation.objects.select_for_update().filter(order=order, status="active").order_by("product_id", "id"))
    lock_products({r.product_id for r in rows})
    for row in rows:
        inv = _lock(row.product, row.warehouse)
        _apply(inv, T.SHIPMENT, physical=-row.quantity, reserved=-row.quantity, user=user, reference=order.number, order=order)
        row.status, row.unit_cost = StockReservation.Status.CONSUMED, inv.average_cost
        row.save()
        cost_total += inv.average_cost * row.quantity
    if rows:
        amount = _rial(cost_total)
        accounting.post_entry("cost_of_goods", f"بهای تمام‌شده سفارش {order.number}", [("5101", amount, 0, None), ("1105", 0, amount, None)],
                              source_key=f"cogs:{order.pk}:{rows[-1].pk}", reference=order.number, user=user)
    return bool(rows)


@transaction.atomic
def take_back(order, quantities: dict, *, user, reference):
    """Goods returned by the customer go back at the cost they left with."""
    warehouse, total = default_warehouse(), Decimal(0)
    for product_id, quantity in sorted(quantities.items()):
        shipped = StockReservation.objects.filter(order=order, product_id=product_id, status="consumed").select_related("product").first()
        if shipped is None:
            if order.shipped_at and not StockReservation.objects.filter(order=order, product_id=product_id).exists():
                continue  # sold from a supplier's list, never counted in the warehouse
            raise BusinessError("این کالا از انبار خارج نشده است.")
        inv = _lock(shipped.product, warehouse)
        _add_at_cost(inv, quantity, shipped.unit_cost)
        _apply(inv, T.RETURN, physical=quantity, user=user, reference=reference, order=order, unit_cost=shipped.unit_cost)
        total += shipped.unit_cost * quantity
    amount = _rial(total)
    accounting.post_entry("cost_of_goods_return", f"برگشت بهای تمام‌شده {reference}", [("1105", amount, 0, None), ("5101", 0, amount, None)],
                          source_key=f"cogs-return:{reference}", reference=reference, user=user)
