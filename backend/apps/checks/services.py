from django.db import transaction
from django.utils import timezone

from apps.accounting.services import BANK, CHECKS
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.text import ascii_digits
from apps.finance.services import post_customer_entry
from apps.payments.services import approve_payment, create_payment, reverse_payment

from .models import Check, CheckStatusHistory

S = Check.Status
TRANSITIONS = {
    S.RECEIVED: [S.PENDING, S.APPROVED, S.REJECTED],
    S.PENDING: [S.APPROVED, S.REJECTED],
    S.APPROVED: [S.DEPOSITED, S.CLEARED, S.RETURNED],
    S.DEPOSITED: [S.CLEARED, S.BOUNCED],
    S.BOUNCED: [S.RETURNED],
}


@transaction.atomic
def register_check(*, user, customer, number, bank, order=None, **fields):
    number = ascii_digits(number).strip()
    if order and order.customer_id != customer.pk:
        raise BusinessError("سفارش متعلق به این مشتری نیست.")
    if Check.objects.filter(bank=bank, number=number).exclude(status__in=[S.REJECTED, S.RETURNED]).exists():
        raise ConflictError("این چک قبلاً ثبت شده است.", "duplicate_check", fields={"number": ["تکراری است."]})
    check = Check.objects.create(customer=customer, number=number, bank=bank, order=order, created_by=user, **fields)
    CheckStatusHistory.objects.create(check_document=check, to_status=S.RECEIVED, user=user)
    audit("check.create", check, new={"number": number, "bank": bank, "amount": check.amount, "due_date": check.due_date}, user=user)
    return check


@transaction.atomic
def change_status(check_id, to_status, *, user, note="", bank_account=None):
    check = Check.objects.select_for_update(of=("self",)).select_related("customer", "order", "bank_account").get(pk=check_id)
    old = check.status
    if to_status not in TRANSITIONS.get(old, []):
        raise BusinessError("این تغییر وضعیت برای چک مجاز نیست.")
    if to_status in (S.REJECTED, S.BOUNCED, S.RETURNED) and not note:
        raise BusinessError("نوشتن دلیل الزامی است.", fields={"note": ["الزامی است."]})
    if to_status in (S.DEPOSITED, S.CLEARED):
        check.bank_account = bank_account or check.bank_account
        if check.bank_account is None:
            raise BusinessError("حساب بانکی مقصد را انتخاب کنید.", fields={"bank_account": ["الزامی است."]})

    if to_status == S.APPROVED:
        order = check.order if check.order and check.order.status in check.order.COMMITTED else None
        payment = create_payment(method="check", check=True, amount=check.amount, paid_on=timezone.localdate(), user=user,
                                 customer=check.customer, order=order, description=f"چک {check.number} بانک {check.bank}",
                                 idempotency_key=f"check:{check.pk}")
        check.payment = payment
        approve_payment(payment.pk, user=user, note="تأیید چک")
    elif to_status == S.CLEARED:
        post_customer_entry("check_cleared", f"وصول چک {check.number} {check.bank}",
                            [(BANK, check.amount, 0, None, check.bank_account), (CHECKS, 0, check.amount, None)],
                            source_key=f"check-cleared:{check.pk}", reference=check.payment.number, user=user)
    elif to_status == S.BOUNCED or (to_status == S.RETURNED and old == S.APPROVED):
        reverse_payment(check.payment_id, user=user, note=f"{check.Status(to_status).label}: {note}", from_check=True)

    check.status = to_status
    check.save()
    CheckStatusHistory.objects.create(check_document=check, from_status=old, to_status=to_status, note=note, user=user)
    audit("check.status", check, old={"status": old}, new={"status": to_status}, summary=note, user=user)
    return check
