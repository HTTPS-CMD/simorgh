"""Lock order everywhere: payment, then orders, then the customer account."""
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.accounting.services import BANK, CASH, CHECKS, RECEIVABLE
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.numbering import next_number
from apps.common.text import ascii_digits
from apps.finance.services import credit_summary, lock_account, post_customer_entry
from apps.notifications.services import notify, notify_staff
from apps.orders.models import Order

from .models import BankTransaction, Payment, PaymentAllocation

S = Payment.Status


def _validate(*, method, direction, bank_account, tracking_number, customer, order, counter_account, receipt=None):
    if method in (Payment.Method.CARD, Payment.Method.BANK, Payment.Method.ONLINE):
        if bank_account is None:
            raise BusinessError("حساب بانکی را انتخاب کنید.", fields={"bank_account": ["الزامی است."]})
        if not tracking_number and not receipt:
            raise BusinessError("شماره پیگیری الزامی است.", fields={"tracking_number": ["الزامی است."]})
        if tracking_number and method != Payment.Method.ONLINE and Payment.objects.filter(method=method, tracking_number=tracking_number, status__in=[S.PENDING, S.APPROVED]).exists():
            raise ConflictError("پرداختی با این شماره پیگیری قبلاً ثبت شده است.", "duplicate_payment",
                                fields={"tracking_number": ["تکراری است."]})
    if order is not None:
        if customer is None or order.customer_id != customer.pk:
            raise BusinessError("سفارش متعلق به این مشتری نیست.")
        if order.status not in Order.COMMITTED:
            raise BusinessError("پرداخت فقط برای سفارش تأییدشده ثبت می‌شود.")
    if customer is None and (direction == Payment.Direction.IN or counter_account is None):
        raise BusinessError("مشتری یا حساب مقابل را مشخص کنید.")


@transaction.atomic
def create_payment(*, method, amount, paid_on, user, direction="in", customer=None, order=None, bank_account=None, counter_account=None,
                   tracking_number="", idempotency_key=None, **extra):
    """Returns the existing payment when the same request is sent again with the same key."""
    if idempotency_key:
        existing = Payment.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            if existing.created_by_id != getattr(user, "pk", None) or existing.amount != amount:
                raise ConflictError("این کلید قبلاً برای درخواست دیگری استفاده شده است.", "idempotency_conflict")
            return existing
    if method == Payment.Method.CHECK and "check" not in extra:
        raise BusinessError("چک از بخش چک‌ها ثبت می‌شود.")
    extra.pop("check", None)
    if paid_on > timezone.localdate():
        raise BusinessError("تاریخ پرداخت نمی‌تواند در آینده باشد.", fields={"paid_on": ["در آینده است."]})
    tracking_number = ascii_digits(tracking_number or "").strip()
    _validate(method=method, direction=direction, bank_account=bank_account, tracking_number=tracking_number, customer=customer,
              order=order, counter_account=counter_account, receipt=extra.get("receipt") if method == Payment.Method.CARD else None)
    payment = Payment.objects.create(
        number=next_number("PAY"), method=method, amount=amount, paid_on=paid_on, direction=direction, customer=customer, order=order,
        bank_account=bank_account, counter_account=counter_account, tracking_number=tracking_number, idempotency_key=idempotency_key,
        created_by=user, **extra)
    audit("payment.create", payment, new={"number": payment.number, "amount": amount, "method": method, "direction": direction}, user=user)
    if order is not None:
        sync_order_payment(order.pk)
    if direction == Payment.Direction.IN and customer and method not in (Payment.Method.CHECK, Payment.Method.ONLINE):
        notify("payment_submitted", customer.user, {"payment": payment.number}, link="/portal/payments", order=order)
        notify_staff("payments.approve", "پرداخت جدید در انتظار تأیید", f"{customer.business_name} - {payment.number}", "/admin/finance/payments")
    return payment


def _money_line(payment, incoming):
    code = {Payment.Method.CASH: CASH, Payment.Method.CHECK: CHECKS}.get(payment.method, BANK)
    bank = payment.bank_account if code == BANK else None
    return (code, payment.amount, 0, None, bank) if incoming else (code, 0, payment.amount, None, bank)


def _tell_checkout(payment):
    from apps.checkout.services import on_payment_reviewed

    on_payment_reviewed(payment)


@transaction.atomic
def approve_payment(payment_id, *, user, note=""):
    payment = Payment.objects.select_for_update(of=("self",)).select_related("customer__user", "bank_account", "counter_account").get(pk=payment_id)
    if payment.status != S.PENDING:
        raise ConflictError("این پرداخت قبلاً بررسی شده است.", "already_reviewed")
    if payment.order_id:
        Order.objects.select_for_update().get(pk=payment.order_id)
    if payment.customer:
        lock_account(payment.customer)
    incoming = payment.direction == Payment.Direction.IN
    if not incoming and payment.customer and payment.amount > -credit_balance(payment.customer):
        raise BusinessError("مبلغ بازپرداخت از بستانکاری مشتری بیشتر است.")
    other = (RECEIVABLE, 0, payment.amount, payment.customer) if incoming else (
        (RECEIVABLE, payment.amount, 0, payment.customer) if payment.customer else (payment.counter_account.code, payment.amount, 0, None))
    label = "دریافت" if incoming else "پرداخت"
    post_customer_entry("payment_in" if incoming else "payment_out", f"{label} {payment.get_method_display()} {payment.number}",
                        [_money_line(payment, incoming), other], source_key=f"payment:{payment.pk}", reference=payment.number, user=user)
    payment.status, payment.reviewed_by, payment.reviewed_at, payment.review_note = S.APPROVED, user, timezone.now(), note
    payment.save()
    if payment.method in (Payment.Method.CARD, Payment.Method.BANK, Payment.Method.ONLINE) and not BankTransaction.objects.filter(payment=payment).exists():
        BankTransaction.objects.create(
            number=next_number("BNK"), transaction_type="deposit" if incoming else "withdrawal", amount=payment.amount,
            transaction_date=payment.paid_on, bank_account=payment.bank_account, counterparty=payment.counterparty,
            counterparty_account=payment.counterparty_account, tracking_number=payment.tracking_number, description=payment.description,
            receipt=payment.receipt, customer=payment.customer, order=payment.order, payment=payment, status="verified",
            created_by=payment.created_by, reviewed_by=user)
    audit("payment.approve", payment, old={"status": "pending"}, new={"status": "approved", "amount": payment.amount}, user=user, summary=note)
    if incoming and payment.order_id:
        _allocate_available(payment, payment.order_id)
        sync_order_payment(payment.order_id, user=user)
        if user is not None:
            Order.objects.filter(pk=payment.order_id).update(finance_employee=user)
    if incoming and payment.customer:
        from apps.invoices.services import issue_receipt

        issue_receipt(payment, user=user)
        notify("payment_approved", payment.customer.user, {"payment": payment.number}, link="/portal/payments", order=payment.order)
    _tell_checkout(payment)
    return payment


@transaction.atomic
def reject_payment(payment_id, *, user, note):
    payment = Payment.objects.select_for_update().get(pk=payment_id)
    if payment.status != S.PENDING:
        raise ConflictError("این پرداخت قبلاً بررسی شده است.", "already_reviewed")
    if not note:
        raise BusinessError("دلیل رد پرداخت الزامی است.", fields={"note": ["الزامی است."]})
    payment.status, payment.reviewed_by, payment.reviewed_at, payment.review_note = S.REJECTED, user, timezone.now(), note
    payment.save()
    audit("payment.reject", payment, old={"status": "pending"}, new={"status": "rejected"}, summary=note, user=user)
    _tell_checkout(payment)
    if payment.order_id:
        sync_order_payment(payment.order_id)
    if payment.customer:
        notify("payment_rejected", payment.customer.user, {"payment": payment.number}, link="/portal/payments", order=payment.order)
    return payment


@transaction.atomic
def reverse_payment(payment_id, *, user, note, from_check=False):
    """Cancels the effect of an approved payment with a counter entry. The original stays in the books."""
    payment = Payment.objects.select_for_update(of=("self",)).select_related("customer", "bank_account", "counter_account").get(pk=payment_id)
    if payment.status != S.APPROVED:
        raise BusinessError("فقط پرداخت تأییدشده قابل برگشت است.")
    if payment.method == Payment.Method.CHECK and not from_check:
        raise BusinessError("پرداخت چکی از طریق تغییر وضعیت چک برگشت می‌خورد.")
    if not note:
        raise BusinessError("دلیل برگشت الزامی است.", fields={"note": ["الزامی است."]})
    order_ids = sorted(payment.allocations.filter(is_active=True).values_list("order_id", flat=True))
    list(Order.objects.select_for_update().filter(pk__in=order_ids).order_by("pk"))
    incoming = payment.direction == Payment.Direction.IN
    other = (RECEIVABLE, payment.amount, 0, payment.customer) if incoming else (
        (RECEIVABLE, 0, payment.amount, payment.customer) if payment.customer else (payment.counter_account.code, 0, payment.amount, None))
    post_customer_entry("payment_reversal", f"برگشت {payment.number}: {note}", [other, _money_line(payment, not incoming)],
                        source_key=f"payment-reversal:{payment.pk}", reference=payment.number, user=user)
    payment.allocations.filter(is_active=True).update(is_active=False)
    payment.status, payment.review_note = S.REVERSED, note
    payment.save()
    audit("payment.reverse", payment, old={"status": "approved"}, new={"status": "reversed"}, summary=note, user=user)
    for order_id in order_ids:
        sync_order_payment(order_id, user=user)
    return payment


def credit_balance(customer) -> Decimal:
    return credit_summary(customer)["balance"]


# ------------------------------------------------------------- allocation
def unallocated(payment) -> Decimal:
    used = payment.allocations.filter(is_active=True).aggregate(s=Sum("amount"))["s"] or Decimal(0)
    return payment.amount - used


def _allocate_available(payment, order_id, amount=None):
    order = Order.objects.select_for_update().get(pk=order_id)
    if order.status not in Order.COMMITTED:
        return Decimal(0)
    take = min(unallocated(payment), max(Decimal(0), order.amount_due))
    if amount is not None:
        if amount > take:
            raise BusinessError("مبلغ تخصیص از ماندهٔ پرداخت یا بدهی سفارش بیشتر است.")
        take = amount
    if take > 0:
        PaymentAllocation.objects.create(payment=payment, order=order, amount=take)
    return take


@transaction.atomic
def allocate(payment_id, order_id, amount, *, user):
    payment = Payment.objects.select_for_update().get(pk=payment_id)
    order = Order.objects.get(pk=order_id)
    if payment.status != S.APPROVED or payment.direction != "in" or payment.customer_id != order.customer_id:
        raise BusinessError("این پرداخت به این سفارش قابل تخصیص نیست.")
    if order.status not in Order.COMMITTED:
        raise BusinessError("سفارش هنوز تأیید نشده یا لغو شده است.")
    if not _allocate_available(payment, order_id, amount):
        raise BusinessError("مبلغی برای تخصیص باقی نمانده است.")
    audit("payment.allocate", payment, new={"order": order.number, "amount": amount}, user=user)
    sync_order_payment(order_id, user=user)
    return payment


@transaction.atomic
def trim_allocations(order_id):
    """After a cancellation, a return or a smaller order, surplus money goes back to the customer's account credit."""
    order = Order.objects.select_for_update().get(pk=order_id)
    target = Decimal(0) if order.status == Order.Status.CANCELLED else max(Decimal(0), order.payable)
    rows = list(PaymentAllocation.objects.select_for_update().filter(order=order, is_active=True).order_by("-id"))
    surplus = sum(r.amount for r in rows) - target
    for row in rows:
        if surplus <= 0:
            break
        cut = min(surplus, row.amount)
        row.is_active = False
        row.save()
        if row.amount > cut:
            PaymentAllocation.objects.create(payment=row.payment, order=order, amount=row.amount - cut)
        surplus -= cut


@transaction.atomic
def sync_order_payment(order_id, *, user=None):
    """Recalculates paid_amount and payment_status from the approved allocations."""
    from apps.orders.services import on_payment_changed

    order = Order.objects.select_for_update().get(pk=order_id)
    paid = PaymentAllocation.objects.filter(order=order, is_active=True, payment__status=S.APPROVED).aggregate(s=Sum("amount"))["s"] or Decimal(0)
    P = Order.PaymentStatus
    pending = Payment.objects.filter(order=order, status=S.PENDING, direction="in").exists()
    if order.status == Order.Status.CANCELLED:
        status = P.REFUNDED if order.paid_amount > 0 or order.payment_status == P.REFUNDED else P.UNPAID
    elif paid >= order.payable and (paid > 0 or order.returned_total > 0):
        status = P.PAID
    elif order.payment_method == Order.PaymentMethod.CREDIT and order.status in Order.COMMITTED:
        status = P.CREDIT
    elif pending:
        status = P.PENDING
    else:
        status = P.PARTIAL if paid > 0 else P.UNPAID
    if (order.paid_amount, order.payment_status) != (paid, status):
        order.paid_amount, order.payment_status = paid, status
        order.save(update_fields=["paid_amount", "payment_status", "updated_at"])
        on_payment_changed(order, user=user)
    return order


# ------------------------------------------------------ bank transactions
@transaction.atomic
def create_bank_transaction(*, user, tracking_number="", **fields):
    tracking_number = ascii_digits(tracking_number or "").strip()
    if not fields.get("customer") and not fields.get("counter_account"):
        raise BusinessError("مشتری یا حساب مقابل را مشخص کنید.", fields={"counter_account": ["یکی از دو مورد الزامی است."]})
    if fields.get("order") and fields["order"].customer_id != getattr(fields.get("customer"), "pk", None):
        raise BusinessError("سفارش متعلق به این مشتری نیست.")
    if fields.get("counter_account") and fields["counter_account"].code in (RECEIVABLE, BANK):
        raise BusinessError("این حساب نمی‌تواند حساب مقابل باشد.")
    if tracking_number and BankTransaction.objects.filter(
            bank_account=fields["bank_account"], tracking_number=tracking_number, transaction_type=fields["transaction_type"]
    ).exclude(status="rejected").exists():
        raise ConflictError("تراکنشی با این شماره پیگیری قبلاً ثبت شده است.", "duplicate_payment")
    item = BankTransaction.objects.create(number=next_number("BNK"), created_by=user, tracking_number=tracking_number, **fields)
    audit("bank_transaction.create", item, new={"number": item.number, "amount": item.amount, "type": item.transaction_type}, user=user)
    return item


@transaction.atomic
def review_bank_transaction(pk, *, user, approve, note=""):
    item = BankTransaction.objects.select_for_update(of=("self",)).select_related("customer", "order", "bank_account", "counter_account").get(pk=pk)
    if item.status != "pending":
        raise ConflictError("این تراکنش قبلاً بررسی شده است.", "already_reviewed")
    if not approve:
        if not note:
            raise BusinessError("دلیل رد الزامی است.", fields={"note": ["الزامی است."]})
        item.status = "rejected"
    else:
        incoming = item.transaction_type == "deposit"
        if item.customer or not incoming:
            # A customer deposit or an outgoing payment becomes a real payment, so it follows one single path.
            payment = create_payment(
                method="bank", amount=item.amount, paid_on=item.transaction_date, user=user, direction="in" if incoming else "out",
                customer=item.customer, order=item.order, bank_account=item.bank_account, counter_account=item.counter_account,
                tracking_number=item.tracking_number or item.number, counterparty=item.counterparty,
                counterparty_account=item.counterparty_account, receipt=item.receipt, description=item.description,
                idempotency_key=f"bank-transaction:{item.pk}")
            item.payment = payment
            item.save()
            approve_payment(payment.pk, user=user, note=note)
        else:
            post_customer_entry("bank_deposit", f"واریز {item.number} {item.description}",
                                [(BANK, item.amount, 0, None, item.bank_account), (item.counter_account.code, 0, item.amount, None)],
                                source_key=f"bank-transaction:{item.pk}", reference=item.number, user=user)
        item.status = "verified"
    item.reviewed_by, item.review_note = user, note
    item.save()
    audit("bank_transaction.review", item, old={"status": "pending"}, new={"status": item.status}, summary=note, user=user)
    return item
