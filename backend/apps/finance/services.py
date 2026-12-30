from decimal import Decimal

from django.db import transaction
from django.db.models import F, Sum
from django.utils import timezone

from apps.accounting import services as accounting
from apps.accounting.models import JournalEntry
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError
from apps.customers.models import CustomerType

from .models import CreditLimit, CreditRequest, CustomerAccount, FinancialTransaction

ZERO = Decimal(0)
R = accounting.RECEIVABLE


def ensure_account(customer):
    return CustomerAccount.objects.get_or_create(customer=customer)[0]


def lock_account(customer):
    ensure_account(customer)
    return CustomerAccount.objects.select_for_update().get(customer=customer)


@transaction.atomic
def post_customer_entry(entry_type, description, lines, **kwargs):
    """Posts a journal entry and mirrors its receivable lines in the customer statement, in one transaction."""
    # Accounts first, then the journal number: every money operation takes its locks in this order.
    for customer in sorted({x[3] for x in lines if x[0] == R and x[3] is not None}, key=lambda c: c.pk):
        lock_account(customer)
    entry = accounting.post_entry(entry_type, description, lines, **kwargs)
    if entry is None:
        return None
    for line in entry.lines.select_related("account", "customer").filter(account__code=R).order_by("customer_id", "id"):
        account = lock_account(line.customer)
        account.total_debit += line.debit
        account.total_credit += line.credit
        account.balance += line.debit - line.credit
        account.save()
        FinancialTransaction.objects.create(
            account=account, journal_entry=entry, kind=entry_type, description=description[:300], reference=entry.reference,
            debit=line.debit, credit=line.credit, balance_after=account.balance)
    return entry


@transaction.atomic
def reverse_manual_entry(entry_id, *, user, reason):
    entry = JournalEntry.objects.select_for_update().get(pk=entry_id)
    if entry.entry_type != "manual":
        raise BusinessError("سند خودکار از طریق عملیات اصلی خودش (برگشت فاکتور یا ابطال پرداخت) اصلاح می‌شود.")
    if entry.reversal_of_id or JournalEntry.objects.filter(reversal_of=entry).exists():
        raise BusinessError("این سند قبلاً معکوس شده یا خودش سند معکوس است.")
    if not reason:
        raise BusinessError("دلیل سند معکوس الزامی است.", fields={"reason": ["الزامی است."]})
    lines = [(x.account.code, x.credit, x.debit, x.customer, x.bank_account, x.description)
             for x in entry.lines.select_related("account", "customer", "bank_account")]
    return post_customer_entry("manual_reversal", f"معکوس سند {entry.number}: {reason}", lines,
                               source_key=f"reversal:{entry.pk}", reference=entry.number, user=user, reversal_of=entry)


@transaction.atomic
def set_opening_balance(customer, amount, *, user):
    amount = Decimal(amount)
    account = lock_account(customer)
    if FinancialTransaction.objects.filter(account=account, kind="opening_balance").exists():
        raise BusinessError("ماندهٔ اول دوره قبلاً ثبت شده است؛ برای اصلاح سند دستی بزنید.")
    if not amount:
        raise BusinessError("مبلغ نمی‌تواند صفر باشد.")
    lines = [(R, max(amount, ZERO), max(-amount, ZERO), customer), ("3102", max(-amount, ZERO), max(amount, ZERO), None)]
    post_customer_entry("opening_balance", f"ماندهٔ اول دوره {customer.business_name}", lines,
                        source_key=f"opening:{customer.pk}", reference=customer.code, user=user)
    CustomerAccount.objects.filter(pk=account.pk).update(opening_balance=amount)
    return CustomerAccount.objects.get(pk=account.pk)


# ----------------------------------------------------------------- credit
def credit_summary(customer, exclude_order=None) -> dict:
    """
    used = ledger balance + approved orders that are not invoiced yet + checks that are not cleared yet.
    For a cash order only the money already paid counts, because that payment has lowered the balance before the invoice raises it.
    """
    from apps.checks.models import Check
    from apps.orders.models import Order

    account = ensure_account(customer)
    open_orders = Order.objects.filter(customer=customer, invoiced_at=None, status__in=Order.COMMITTED).exclude(pk=exclude_order)
    credit_total = open_orders.filter(payment_method="credit").aggregate(s=Sum("total"))["s"] or ZERO
    cash_paid = open_orders.exclude(payment_method="credit").aggregate(s=Sum("paid_amount"))["s"] or ZERO
    checks = Check.objects.filter(customer=customer, status__in=Check.OUTSTANDING).aggregate(s=Sum("amount"))["s"] or ZERO
    exposure = account.balance + credit_total + cash_paid + checks
    used = max(ZERO, exposure)
    return {
        "balance": account.balance, "debt": max(ZERO, account.balance), "credit_limit": account.credit_limit, "used_credit": used, "exposure": exposure,
        "available_credit": max(ZERO, account.credit_limit - used), "open_orders": credit_total, "outstanding_checks": checks,
        "total_debit": account.total_debit, "total_credit": account.total_credit, "opening_balance": account.opening_balance,
    }


def require_credit(customer, amount, *, exclude_order=None):
    """Call with the account locked when the decision must hold (approval)."""
    summary = credit_summary(customer, exclude_order)
    if customer.customer_type != CustomerType.CREDIT:
        raise BusinessError("این مشتری نقدی است و سفارش اعتباری ندارد.", "no_credit")
    if summary["credit_limit"] <= 0:
        raise BusinessError("برای این مشتری اعتبار تعریف نشده است.", "no_credit")
    if summary["exposure"] + amount > summary["credit_limit"]:
        raise BusinessError("مبلغ سفارش از اعتبار باقی‌مانده بیشتر است.", "credit_exceeded")


@transaction.atomic
def change_credit_limit(customer, new_limit, *, user, reason):
    from apps.notifications.services import notify

    new_limit = Decimal(new_limit)
    if new_limit < 0:
        raise BusinessError("سقف اعتبار نمی‌تواند منفی باشد.")
    if not reason:
        raise BusinessError("دلیل تغییر سقف اعتبار الزامی است.", fields={"reason": ["الزامی است."]})
    if new_limit and customer.customer_type != CustomerType.CREDIT:
        raise BusinessError("مشتری نقدی سقف اعتبار ندارد. اول نوع مشتری را اعتباری کنید.", "no_credit")
    account = lock_account(customer)
    old = account.credit_limit
    if old == new_limit:
        raise BusinessError("سقف جدید با سقف فعلی یکسان است.")
    CustomerAccount.objects.filter(pk=account.pk).update(credit_limit=new_limit, updated_at=timezone.now())
    CreditLimit.objects.create(account=account, old_limit=old, new_limit=new_limit, reason=reason, user=user)
    audit("credit.limit", account, old={"credit_limit": old}, new={"credit_limit": new_limit}, summary=reason, user=user)
    notify("credit_limit_changed", customer.user, {"business_name": customer.business_name}, link="/portal/finance")


@transaction.atomic
def end_credit(customer, *, user):
    """Before a credit customer becomes a cash customer: nothing may be owed, the limit goes to zero and open requests are closed."""
    from apps.orders.models import Order

    lock_account(customer)
    waiting = Order.objects.filter(customer=customer, status=Order.Status.PENDING, payment_method=Order.PaymentMethod.CREDIT).exists()
    summary = credit_summary(customer)
    if waiting or summary["debt"] or summary["open_orders"] or summary["outstanding_checks"]:
        raise BusinessError("این مشتری هنوز بدهی، چک وصول‌نشده یا سفارش اعتباری باز دارد. بعد از تسویه می‌توانید او را نقدی کنید.", "credit_in_use")
    if summary["credit_limit"]:
        change_credit_limit(customer, 0, user=user, reason="تبدیل به مشتری نقدی")
    customer.credit_requests.filter(status=CreditRequest.Status.PENDING).update(
        status=CreditRequest.Status.REJECTED, response="نوع حساب به نقدی تغییر کرد.", reviewer=user, reviewed_at=timezone.now())


@transaction.atomic
def request_credit(customer, requested_limit, reason):
    from apps.notifications.services import notify_staff

    if customer.credit_requests.filter(status="pending").exists():
        raise BusinessError("یک درخواست در انتظار بررسی دارید.")
    if requested_limit <= ensure_account(customer).credit_limit:
        raise BusinessError("سقف درخواستی باید بیشتر از سقف فعلی باشد.", fields={"requested_limit": ["بیشتر از سقف فعلی وارد کنید."]})
    item = CreditRequest.objects.create(customer=customer, requested_limit=requested_limit, reason=reason)
    audit("credit.request", item, new={"requested_limit": requested_limit})
    notify_staff("credits.manage", "درخواست افزایش اعتبار", customer.business_name, "/admin/finance/credits")
    return item


@transaction.atomic
def review_credit_request(request_id, *, user, approve, approved_limit=None, response=""):
    item = CreditRequest.objects.select_for_update().select_related("customer").get(pk=request_id)
    if item.status != CreditRequest.Status.PENDING:
        raise BusinessError("این درخواست قبلاً بررسی شده است.")
    if approve:
        item.approved_limit = approved_limit or item.requested_limit
        change_credit_limit(item.customer, item.approved_limit, user=user, reason=response or f"درخواست اعتبار {item.pk}")
    elif not response:
        raise BusinessError("دلیل رد درخواست الزامی است.", fields={"response": ["الزامی است."]})
    item.status = CreditRequest.Status.APPROVED if approve else CreditRequest.Status.REJECTED
    item.response, item.reviewer, item.reviewed_at = response, user, timezone.now()
    item.save()
    audit("credit.review", item, new={"status": item.status, "approved_limit": item.approved_limit}, user=user)
    return item


def ledger_mismatches() -> list:
    """Integrity check: customer balances against the general ledger. Must be empty."""
    from apps.accounting.models import JournalEntryLine

    gl = {r["customer"]: r["t"] for r in JournalEntryLine.objects.filter(account__code=R, entry__status="posted").order_by().values("customer")
          .annotate(t=Sum(F("debit") - F("credit")))}
    return [(a.customer_id, a.balance, gl.get(a.customer_id, ZERO)) for a in CustomerAccount.objects.all() if a.balance != gl.get(a.customer_id, ZERO)]
