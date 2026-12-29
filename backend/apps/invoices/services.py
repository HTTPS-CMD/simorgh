from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.accounting.services import RECEIVABLE
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.numbering import next_number
from apps.finance.services import lock_account, post_customer_entry
from apps.inventory import services as inventory
from apps.orders.models import Order, OrderStatusHistory
from apps.pricing.services import tax_amount
from apps.system_settings.services import all_settings, get_setting

from .models import Invoice, InvoiceItem

T = Invoice.Type
PREFIX = {T.PROFORMA: "PRO", T.SALES: "INV", T.RECEIPT: "RCP", T.CREDIT_NOTE: "CRN", T.RETURN: "RET"}


def _company():
    values = all_settings()
    data = {k.split(".", 1)[1]: v for k, v in values.items() if k.startswith("company.") and k != "company.about"}
    return data | {"footer": values["invoice.footer"]}


def _customer(customer):
    return {
        "code": customer.code, "name": customer.user.full_name, "business_name": customer.business_name, "mobile": customer.user.mobile,
        "national_id": customer.national_id, "province": customer.province.name, "city": customer.city, "address": customer.address,
        "postal_code": customer.postal_code,
    }


def _create(document_type, customer, *, user, items=(), **fields):
    invoice = Invoice.objects.create(
        number=next_number(PREFIX[document_type]), document_type=document_type, customer=customer, issued_on=timezone.localdate(),
        company=_company(), customer_data=_customer(customer), created_by=user, **fields)
    InvoiceItem.objects.bulk_create([InvoiceItem(invoice=invoice, **i) for i in items])
    audit(f"invoice.{document_type}", invoice, new={"number": invoice.number, "total": invoice.total}, user=user)
    if invoice.order_id:
        OrderStatusHistory.objects.create(order_id=invoice.order_id, event="document", user=user,
                                          note=f"{invoice.get_document_type_display()} {invoice.number}", data={"invoice": invoice.pk})
    return invoice


def _order_fields(order):
    return {"order": order, "subtotal": order.subtotal, "discount_total": order.discount_total, "tax_rate": order.tax_rate,
            "tax_total": order.tax_total, "shipping_cost": order.shipping_cost, "total": order.total, "paid_at_issue": order.paid_amount}


def _order_items(order):
    return [{"order_item": i, "name": i.name, "sku": i.sku, "unit": i.unit, "quantity": i.quantity, "list_price": i.list_price,
             "unit_discount": i.unit_discount, "unit_price": i.unit_price, "line_total": i.line_total} for i in order.items.all()]


@transaction.atomic
def issue_proforma(order, *, user):
    order.invoices.filter(document_type=T.PROFORMA, status="issued").update(status="superseded")
    return _create(T.PROFORMA, order.customer, user=user, items=_order_items(order), **_order_fields(order))


@transaction.atomic
def issue_sales_invoice(order_id, *, user, note=""):
    order = Order.objects.select_for_update(of=("self",)).select_related("customer__user", "customer__province").get(pk=order_id)
    if order.status not in Order.COMMITTED:
        raise BusinessError("فاکتور فقط برای سفارش تأییدشده صادر می‌شود.")
    if order.invoiced_at:
        raise ConflictError("برای این سفارش قبلاً فاکتور صادر شده است.", "already_invoiced")
    if order.change_requests.filter(status="pending").exists():
        raise BusinessError("ابتدا درخواست تغییر مشتری بررسی شود.")
    if not order.payment_cleared:
        raise BusinessError("پرداخت این سفارش کامل نشده است.", "payment_required")
    lock_account(order.customer)
    inventory.lock_products(order.items.values_list("product_id", flat=True))
    invoice = _create(T.SALES, order.customer, user=user, items=_order_items(order), note=note, **_order_fields(order))
    post_customer_entry("sales_invoice", f"فاکتور فروش {invoice.number} سفارش {order.number}", [
        (RECEIVABLE, order.total, 0, order.customer), ("4101", 0, order.subtotal - order.discount_total, None),
        ("2101", 0, order.tax_total, None), ("4102", 0, order.shipping_cost, None),
    ], source_key=f"invoice:{invoice.pk}", reference=invoice.number, user=user)
    order.invoiced_at = timezone.now()
    order.save(update_fields=["invoiced_at", "updated_at"])
    if get_setting("inventory.deduct_on") == "invoice":
        inventory.consume(order, user=user)
    return invoice


def issue_receipt(payment, *, user):
    return _create(T.RECEIPT, payment.customer, user=user, payment=payment, order=payment.order, total=payment.amount,
                   paid_at_issue=payment.amount, note=f"{payment.get_method_display()} {payment.tracking_number}".strip())


def _locked_invoice(invoice_id):
    order_id = Invoice.objects.values_list("order_id", flat=True).get(pk=invoice_id, document_type=T.SALES)
    order = Order.objects.select_for_update(of=("self",)).select_related("customer__user", "customer__province").get(pk=order_id)
    return Invoice.objects.get(pk=invoice_id), order


def _after_correction(order, amount, user):
    from apps.payments.services import sync_order_payment, trim_allocations

    order.returned_total += amount
    order.save(update_fields=["returned_total", "updated_at"])
    trim_allocations(order.pk)
    sync_order_payment(order.pk, user=user)


@transaction.atomic
def issue_credit_note(invoice_id, amount, *, user, note):
    """Lowers what the customer owes without goods coming back (price correction, later discount, cancellation)."""
    invoice, order = _locked_invoice(invoice_id)
    amount = Decimal(amount)
    if not note:
        raise BusinessError("دلیل صدور اعتبارنامه الزامی است.", fields={"note": ["الزامی است."]})
    if amount <= 0 or amount > order.payable:
        raise BusinessError("مبلغ اعتبارنامه باید مثبت و حداکثر برابر ماندهٔ فاکتور باشد.", fields={"amount": ["معتبر نیست."]})
    net = (amount * 100 / (100 + invoice.tax_rate)).quantize(Decimal(1), ROUND_HALF_UP)
    lock_account(order.customer)
    document = _create(T.CREDIT_NOTE, order.customer, user=user, order=order, original=invoice, note=note, subtotal=net, tax_rate=invoice.tax_rate,
                       tax_total=amount - net, total=amount)
    post_customer_entry("credit_note", f"اعتبارنامه {document.number} بابت {invoice.number}", [
        ("4103", net, 0, None), ("2101", amount - net, 0, None), (RECEIVABLE, 0, amount, order.customer)],
        source_key=f"invoice:{document.pk}", reference=document.number, user=user)
    _after_correction(order, amount, user)
    return document


@transaction.atomic
def issue_return(invoice_id, items, *, user, note, restock=True):
    """items: [{order_item, quantity}]"""
    invoice, order = _locked_invoice(invoice_id)
    if order.status not in (Order.Status.SHIPPED, Order.Status.DELIVERED):
        raise BusinessError("برگشت کالا فقط پس از ارسال سفارش ممکن است.")
    if not note:
        raise BusinessError("دلیل برگشت الزامی است.", fields={"note": ["الزامی است."]})
    rows, quantities, net = [], {}, Decimal(0)
    own = {i.pk: i for i in order.items.select_for_update()}
    for item in items:
        row, quantity = own.get(item["order_item"]), item["quantity"]
        if row is None or quantity < 1 or quantity > row.quantity - row.returned_quantity:
            raise BusinessError("تعداد برگشتی از تعداد قابل برگشت بیشتر است.", "return_quantity")
        row.returned_quantity += quantity
        row.save(update_fields=["returned_quantity"])
        quantities[row.product_id] = quantities.get(row.product_id, 0) + quantity
        net += row.unit_price * quantity
        rows.append({"order_item": row, "name": row.name, "sku": row.sku, "unit": row.unit, "quantity": quantity, "list_price": row.list_price,
                     "unit_discount": row.unit_discount, "unit_price": row.unit_price, "line_total": row.unit_price * quantity})
    if not rows:
        raise BusinessError("کالای برگشتی را انتخاب کنید.")
    tax = tax_amount(net, invoice.tax_rate)
    if net + tax > order.payable:  # earlier credit notes already returned part of this value
        tax = max(Decimal(0), min(tax, order.payable - net))
        net = order.payable - tax
    lock_account(order.customer)
    inventory.lock_products(quantities)
    document = _create(T.RETURN, order.customer, user=user, items=rows, order=order, original=invoice, note=note, subtotal=net,
                       tax_rate=invoice.tax_rate, tax_total=tax, total=net + tax)
    post_customer_entry("sales_return", f"برگشت از فروش {document.number} بابت {invoice.number}", [
        ("4103", net, 0, None), ("2101", tax, 0, None), (RECEIVABLE, 0, net + tax, order.customer)],
        source_key=f"invoice:{document.pk}", reference=document.number, user=user)
    if restock:
        inventory.take_back(order, quantities, user=user, reference=document.number)
    _after_correction(order, net + tax, user)
    return document


@transaction.atomic
def share(invoice_id, *, user, days=14, send=False):
    from apps.notifications.services import notify

    invoice = Invoice.objects.select_for_update(of=("self",)).select_related("customer__user").get(pk=invoice_id)
    invoice.share_expires_at = timezone.now() + timedelta(days=days)
    invoice.save(update_fields=["share_expires_at", "updated_at"])
    url = f"{settings.PUBLIC_BASE_URL.rstrip('/')}/d/{invoice.share_token}"
    audit("invoice.share", invoice, new={"expires_at": invoice.share_expires_at}, user=user)
    if send:
        notify("invoice_link", invoice.customer.user, {"invoice": invoice.number, "link": url}, link=f"/portal/invoices/{invoice.pk}")
    return invoice, url
