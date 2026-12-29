"""Order workflow. Every transition locks the order row, checks the state and writes history."""
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.numbering import next_number
from apps.finance.services import lock_account, require_credit
from apps.inventory import services as inventory
from apps.notifications.services import notify, notify_staff
from apps.pricing.services import quote, tax_amount
from apps.products.models import Product
from apps.products.selectors import with_stock
from apps.system_settings.services import get_setting

from .models import Cart, CartItem, Order, OrderChangeRequest, OrderItem, OrderNote, OrderStatusHistory

S = Order.Status
EDITABLE = [S.PENDING, S.APPROVED, S.AWAITING_PAYMENT, S.PREPARING]
CANCELLABLE = [S.DRAFT, S.PENDING, S.APPROVED, S.AWAITING_PAYMENT, S.PREPARING, S.READY]


def _lock(order_id):
    return Order.objects.select_for_update(of=("self",)).select_related("customer__user").get(pk=order_id)


def _log(order, event, *, user=None, old="", new="", note="", data=None, internal=False):
    OrderStatusHistory.objects.create(order=order, event=event, from_status=old, to_status=new, note=note[:500], user=user,
                                      data=data or {}, is_internal=internal)


def _move(order, to, *, user, event, note="", **fields):
    old = order.status
    order.status = to
    for key, value in fields.items():
        setattr(order, key, value)
    order.save()
    _log(order, event, user=user, old=old, new=to, note=note)
    audit(f"order.{event}", order, old={"status": old}, new={"status": to}, summary=note, user=user)


def _notify(event, order, **context):
    notify(event, order.customer.user, {"order": order.number, **context}, link=f"/portal/orders/{order.pk}", order=order)


# --------------------------------------------------------------- creation
def resolve_items(raw_items) -> list:
    """raw_items: [{product: id, quantity}]. Merges duplicates and checks the product rules."""
    merged = {}
    for item in raw_items:
        merged[item["product"]] = merged.get(item["product"], 0) + item["quantity"]
    if not merged:
        raise BusinessError("سفارش هیچ کالایی ندارد.", "empty_order")
    products = {p.pk: p for p in with_stock(Product.objects.select_related("brand", "category").filter(pk__in=merged))}
    result = []
    for pk, quantity in merged.items():
        product = products.get(pk)
        if product is None or product.status != Product.Status.ACTIVE:
            raise BusinessError("یکی از کالاها دیگر قابل سفارش نیست.", "product_unavailable")
        if quantity < product.min_order_quantity:
            raise BusinessError(f"حداقل سفارش «{product.name}» {product.min_order_quantity} {product.unit} است.", "min_quantity")
        if quantity > product.available_quantity:
            raise ConflictError(f"موجودی «{product.name}» کافی نیست؛ قابل فروش: {product.available_quantity}", "insufficient_stock")
        result.append((product, quantity))
    return result


def _write_items(order, lines):
    OrderItem.objects.bulk_create([
        OrderItem(order=order, product=x.product, name=x.product.name, sku=x.product.sku, brand_name=x.product.brand.name,
                  unit=x.product.unit, quantity=x.quantity, list_price=x.list_price, unit_discount=x.unit_discount, unit_price=x.unit_price,
                  line_total=x.total, price_source=x.source, campaign=x.campaign, campaign_title=x.campaign.title if x.campaign else "")
        for x in lines])


def _set_totals(order, q):
    order.subtotal, order.discount_total, order.tax_rate = q.subtotal, q.discount, q.tax_rate
    order.tax_total, order.shipping_cost, order.total = q.tax, q.shipping, q.total


@transaction.atomic
def place_order(customer, raw_items, *, user, payment_method="cash", note="", address="", source="portal", idempotency_key=None,
                submit=True, clear_cart=False):
    if not customer.is_approved:
        raise BusinessError("حساب مشتری هنوز تأیید نشده است.", "customer_not_approved")
    lock_account(customer)  # serializes orders of one customer, so repeated clicks see the first order
    if idempotency_key:
        existing = Order.objects.filter(customer=customer, idempotency_key=idempotency_key).first()
        if existing:
            return existing
    q = quote(customer, resolve_items(raw_items))
    if submit and payment_method == Order.PaymentMethod.CREDIT:
        require_credit(customer, q.total)
    order = Order(
        number=next_number("ORD"), customer=customer, customer_type=customer.customer_type, payment_method=payment_method, source=source,
        customer_note=note, shipping_address=address or f"{customer.province.name}، {customer.city}، {customer.address}",
        status=S.PENDING if submit else S.DRAFT, submitted_at=timezone.now() if submit else None, idempotency_key=idempotency_key or None,
        created_by=user, sales_employee=user if source == "staff" else None)
    _set_totals(order, q)
    order.save()
    _write_items(order, q.lines)
    _log(order, "created", user=user, new=order.status)
    audit("order.create", order, new={"number": order.number, "total": order.total, "status": order.status}, user=user)
    if clear_cart:
        CartItem.objects.filter(cart__customer=customer).delete()
    if submit:
        _announce(order)
    return order


def _announce(order):
    _notify("order_submitted", order)
    notify_staff("orders.approve", "سفارش جدید", f"{order.number} - {order.customer.business_name}", f"/admin/orders/{order.pk}")


@transaction.atomic
def submit_draft(order_id, *, user):
    """Prices are taken again, because a draft may be old."""
    order = _lock(order_id)
    if order.status != S.DRAFT:
        raise BusinessError("این سفارش پیش‌نویس نیست.")
    if not order.customer.is_approved:
        raise BusinessError("حساب مشتری هنوز تأیید نشده است.", "customer_not_approved")
    lock_account(order.customer)
    items = resolve_items([{"product": i.product_id, "quantity": i.quantity} for i in order.items.all()])
    q = quote(order.customer, items)
    if order.payment_method == Order.PaymentMethod.CREDIT:
        require_credit(order.customer, q.total)
    order.items.all().delete()
    _write_items(order, q.lines)
    _set_totals(order, q)
    _move(order, S.PENDING, user=user, event="submitted", submitted_at=timezone.now())
    _announce(order)
    return order


# ----------------------------------------------------------------- review
@transaction.atomic
def approve_order(order_id, *, user, shipping_cost=None, note=""):
    from apps.integrations.services import order_approved
    from apps.invoices.services import issue_proforma
    from apps.payments.services import sync_order_payment

    order = _lock(order_id)
    if order.status != S.PENDING:
        raise ConflictError("این سفارش قبلاً بررسی شده است.", "already_reviewed")
    if not order.customer.is_approved:
        raise BusinessError("حساب مشتری فعال نیست.", "customer_not_approved")
    if shipping_cost is not None:
        order.total += Decimal(shipping_cost) - order.shipping_cost
        order.shipping_cost = Decimal(shipping_cost)
    lock_account(order.customer)
    if order.payment_method == Order.PaymentMethod.CREDIT:
        require_credit(order.customer, order.total, exclude_order=order.pk)
    inventory.reserve(order, {i.product_id: i.quantity for i in order.items.all()}, user=user)
    _move(order, S.APPROVED, user=user, event="approved", note=note, approved_at=timezone.now(), sales_employee=user)
    issue_proforma(order, user=user)
    _notify("order_approved", order)
    if order.payment_method == Order.PaymentMethod.CASH:
        _move(order, S.AWAITING_PAYMENT, user=user, event="awaiting_payment")
        _notify("payment_requested", order)
        notify_staff("payments.view", "سفارش در انتظار پرداخت", order.number, f"/admin/orders/{order.pk}")
    order = sync_order_payment(order.pk, user=user)
    order_approved(order)
    return Order.objects.get(pk=order.pk)


@transaction.atomic
def reject_order(order_id, *, user, reason):
    order = _lock(order_id)
    if order.status != S.PENDING:
        raise ConflictError("این سفارش قبلاً بررسی شده است.", "already_reviewed")
    if not reason:
        raise BusinessError("دلیل رد سفارش الزامی است.", fields={"note": ["الزامی است."]})
    _move(order, S.REJECTED, user=user, event="rejected", note=reason, reject_reason=reason, sales_employee=user)
    _notify("order_rejected", order)
    return order


@transaction.atomic
def switch_to_credit(order_id, *, user):
    """Covers the unpaid remainder of a cash order with the customer's credit (mixed payment)."""
    from apps.payments.services import sync_order_payment

    order = _lock(order_id)
    if order.status != S.AWAITING_PAYMENT or order.payment_method == Order.PaymentMethod.CREDIT:
        raise BusinessError("این سفارش قابل تبدیل به فروش اعتباری نیست.")
    lock_account(order.customer)
    require_credit(order.customer, order.total, exclude_order=order.pk)
    _move(order, S.APPROVED, user=user, event="credit_used", payment_method=Order.PaymentMethod.CREDIT)
    return sync_order_payment(order.pk, user=user)


def on_payment_changed(order, *, user=None):
    """Called by payments, with the order locked, after paid_amount changed."""
    _log(order, "payment", user=user, data={"paid_amount": str(order.paid_amount), "payment_status": order.payment_status})
    if order.status == S.AWAITING_PAYMENT and order.payment_status == Order.PaymentStatus.PAID:
        _move(order, S.PREPARING, user=user, event="preparing")
        _notify("order_preparing", order)
        notify_staff("orders.fulfill", "سفارش آمادهٔ جمع‌آوری", order.number, f"/admin/orders/{order.pk}")


# ------------------------------------------------------------- fulfilment
@transaction.atomic
def advance(order_id, to, *, user, note="", carrier="", tracking_code="", receiver_name=""):
    from apps.integrations.services import order_shipped
    from apps.invoices.services import issue_sales_invoice

    order = _lock(order_id)
    allowed = {S.APPROVED: S.PREPARING, S.PREPARING: S.READY, S.READY: S.SHIPPED, S.SHIPPED: S.DELIVERED}
    if allowed.get(order.status) != to:
        raise BusinessError("این تغییر وضعیت مجاز نیست.", "invalid_transition")
    if to != S.DELIVERED and not order.payment_cleared:
        raise BusinessError("پرداخت این سفارش کامل نشده است.", "payment_required")
    if to in (S.READY, S.SHIPPED) and order.change_requests.filter(status="pending").exists():
        raise BusinessError("ابتدا درخواست تغییر مشتری را بررسی کنید.", "pending_change")
    now = timezone.now()
    if to == S.PREPARING:
        _move(order, to, user=user, event="preparing", note=note)
        _notify("order_preparing", order)
    elif to == S.READY:
        _move(order, to, user=user, event="ready", note=note)
    elif to == S.SHIPPED:
        if order.invoiced_at is None and get_setting("sales.auto_invoice_on_ship"):
            issue_sales_invoice(order.pk, user=user)
            order.refresh_from_db()
        inventory.consume(order, user=user)
        _move(order, to, user=user, event="shipped", note=note, shipped_at=now, carrier=carrier, tracking_code=tracking_code)
        _notify("order_shipped", order)
        order_shipped(order)
    else:
        _move(order, to, user=user, event="delivered", note=note, delivered_at=now, receiver_name=receiver_name)
        _notify("order_delivered", order)
    return order


@transaction.atomic
def cancel_order(order_id, *, user, reason, by_customer=False):
    from apps.integrations.services import order_cancelled
    from apps.payments.services import sync_order_payment, trim_allocations

    order = _lock(order_id)
    if by_customer and order.status not in (S.DRAFT, S.PENDING):
        raise BusinessError("پس از تأیید سفارش، باید درخواست لغو ثبت کنید.", "needs_change_request")
    if order.status not in CANCELLABLE:
        raise BusinessError("این سفارش قابل لغو نیست. برای کالای ارسال‌شده سند برگشت صادر کنید.")
    if order.invoiced_at and order.payable > 0:
        raise BusinessError("این سفارش فاکتور قطعی دارد. ابتدا واحد مالی برای کل مبلغ اعتبارنامه صادر کند.", "invoiced")
    if not reason:
        raise BusinessError("دلیل لغو الزامی است.", fields={"note": ["الزامی است."]})
    was_committed = order.status in Order.COMMITTED
    inventory.release(order, user=user)
    _move(order, S.CANCELLED, user=user, event="cancelled", note=reason)
    order.change_requests.filter(status="pending").update(status="rejected", response="سفارش لغو شد", reviewed_at=timezone.now())
    trim_allocations(order.pk)
    order = sync_order_payment(order.pk, user=user)
    _notify("order_cancelled", order)
    if was_committed:
        order_cancelled(order)
    return order


# -------------------------------------------------------- change requests
@transaction.atomic
def request_change(order_id, *, user, kind, items=(), reason=""):
    order = _lock(order_id)
    K = OrderChangeRequest.Kind
    if order.status not in EDITABLE + ([S.READY] if kind == K.CANCEL else []):
        raise BusinessError("در این مرحله امکان ثبت درخواست تغییر وجود ندارد.")
    if order.invoiced_at:
        raise BusinessError("برای این سفارش فاکتور صادر شده است.")
    if order.change_requests.filter(status="pending").exists():
        raise BusinessError("یک درخواست در انتظار بررسی دارید.")
    current = {i.product_id: i for i in order.items.all()}
    clean = []
    if kind != K.CANCEL:
        if not items:
            raise BusinessError("کالا را مشخص کنید.", fields={"items": ["الزامی است."]})
        products = {p.pk: p for p in Product.objects.filter(pk__in=[i["product"] for i in items], status="active")}
        for item in items:
            pk, quantity = item["product"], 0 if kind == K.REMOVE else item.get("quantity") or 0
            exists = pk in current
            if (kind == K.ADD) == exists or (kind == K.ADD and pk not in products):
                raise BusinessError("کالای انتخاب‌شده با نوع درخواست سازگار نیست.")
            if kind != K.REMOVE and quantity < 1:
                raise BusinessError("تعداد باید حداقل ۱ باشد.")
            name = current[pk].name if exists else products[pk].name
            clean.append({"product": pk, "name": name, "quantity": quantity, "old_quantity": current[pk].quantity if exists else 0})
        if kind == K.REMOVE and len({c["product"] for c in clean}) >= len(current):
            raise BusinessError("برای حذف همه کالاها، درخواست لغو ثبت کنید.")
    elif not reason:
        raise BusinessError("دلیل لغو را بنویسید.", fields={"reason": ["الزامی است."]})
    change = OrderChangeRequest.objects.create(order=order, kind=kind, items=clean, reason=reason, created_by=user)
    _log(order, "change_requested", user=user, note=change.get_kind_display(), data={"items": clean, "reason": reason})
    audit("order.change_request", change, new={"order": order.number, "kind": kind, "items": clean}, user=user)
    notify_staff("orders.changes", "درخواست تغییر سفارش", f"{order.number} - {change.get_kind_display()}", f"/admin/orders/{order.pk}")
    return change


@transaction.atomic
def review_change(change_id, *, user, approve, response=""):
    order_id = OrderChangeRequest.objects.values_list("order_id", flat=True).get(pk=change_id)
    order = _lock(order_id)
    change = OrderChangeRequest.objects.select_for_update().get(pk=change_id)
    if change.status != "pending":
        raise ConflictError("این درخواست قبلاً بررسی شده است.", "already_reviewed")
    if not approve and not response:
        raise BusinessError("دلیل رد درخواست الزامی است.", fields={"response": ["الزامی است."]})
    change.status = "approved" if approve else "rejected"
    change.response, change.reviewer, change.reviewed_at = response, user, timezone.now()
    change.save()
    _log(order, f"change_{change.status}", user=user, note=response, data={"kind": change.kind, "items": change.items})
    audit("order.change_review", change, new={"status": change.status, "order": order.number}, summary=response, user=user)
    if approve:
        if change.kind == OrderChangeRequest.Kind.CANCEL:
            cancel_order(order.pk, user=user, reason=change.reason)
        else:
            _apply_quantities(order, {i["product"]: i["quantity"] for i in change.items}, user=user)
    _notify("order_change_reviewed", order, result="تأیید" if approve else "رد")
    return change


def _apply_quantities(order, targets, *, user):
    """Sets absolute quantities. Existing lines keep their price snapshot; new lines get today's price."""
    from apps.integrations.services import order_changed
    from apps.invoices.services import issue_proforma
    from apps.payments.services import sync_order_payment, trim_allocations

    if order.status not in EDITABLE or order.invoiced_at:
        raise BusinessError("این سفارش دیگر قابل ویرایش نیست.")
    committed = order.status in Order.COMMITTED
    lock_account(order.customer)
    inventory.lock_products(targets)
    items = {i.product_id: i for i in order.items.select_related("product")}
    old_total, more, less, added = order.total, {}, {}, []
    products = {p.pk: p for p in Product.objects.select_related("brand", "category").filter(pk__in=targets)}
    for pk, quantity in targets.items():
        item, product = items.get(pk), products[pk]
        before = item.quantity if item else 0
        if quantity and quantity < product.min_order_quantity:
            raise BusinessError(f"حداقل سفارش «{product.name}» {product.min_order_quantity} است.", "min_quantity")
        if quantity > before:
            more[pk] = quantity - before
        elif quantity < before:
            less[pk] = before - quantity
        if item is None:
            added.append((product, quantity))
        elif quantity == 0:
            item.delete()
        else:
            item.quantity, item.line_total = quantity, item.unit_price * quantity
            item.save()
    if added:
        _write_items(order, quote(order.customer, added, shipping=0).lines)
    rows = list(order.items.all())
    if not rows:
        raise BusinessError("سفارش نمی‌تواند بدون کالا باشد.")
    order.subtotal = sum(i.list_price * i.quantity for i in rows)
    order.discount_total = sum(i.unit_discount * i.quantity for i in rows)
    order.tax_total = tax_amount(order.subtotal - order.discount_total, order.tax_rate)
    order.total = order.subtotal - order.discount_total + order.tax_total + order.shipping_cost
    if order.payment_method == Order.PaymentMethod.CREDIT and order.total > old_total:
        require_credit(order.customer, order.total, exclude_order=order.pk)
    if committed:
        if less:
            inventory.release(order, user=user, quantities=less)
        if more:
            inventory.reserve(order, more, user=user)
    order.save()
    _log(order, "edited", user=user, data={"quantities": {str(k): v for k, v in targets.items()}, "old_total": str(old_total), "new_total": str(order.total)})
    if committed:
        trim_allocations(order.pk)
        issue_proforma(order, user=user)
        sync_order_payment(order.pk, user=user)
        order_changed(order)


def add_note(order, *, user, text):
    note = OrderNote.objects.create(order=order, user=user, text=text)
    audit("order.note", note, new={"order": order.number}, user=user)
    return note


# ------------------------------------------------------------------- cart
@transaction.atomic
def set_cart_item(customer, product_id, quantity):
    cart, _ = Cart.objects.get_or_create(customer=customer)
    if quantity <= 0:
        cart.items.filter(product=product_id).delete()
        return cart
    product = with_stock(Product.objects.filter(status="active")).filter(pk=product_id).first()
    if product is None:
        raise BusinessError("این کالا قابل سفارش نیست.", "product_unavailable")
    if quantity < product.min_order_quantity:
        raise BusinessError(f"حداقل سفارش این کالا {product.min_order_quantity} {product.unit} است.", "min_quantity")
    if quantity > product.available_quantity:
        raise ConflictError(f"موجودی کافی نیست؛ قابل فروش: {product.available_quantity}", "insufficient_stock")
    CartItem.objects.update_or_create(cart=cart, product=product, defaults={"quantity": quantity})
    return cart
