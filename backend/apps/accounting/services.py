from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.jalali import jalali_year, jalali_year_range
from apps.common.numbering import next_number

from .models import AccountingPeriod, BankAccount, ChartOfAccount, JournalEntry, JournalEntryLine

# code: (name, type). These accounts are used by automatic postings.
SYSTEM_ACCOUNTS = {
    "1101": ("صندوق", "asset"), "1102": ("بانک", "asset"), "1103": ("حساب‌های دریافتنی تجاری", "asset"),
    "1104": ("اسناد دریافتنی", "asset"), "1105": ("موجودی کالا", "asset"),
    "2101": ("مالیات بر ارزش افزوده پرداختنی", "liability"), "2102": ("حساب واسط خرید کالا", "liability"),
    "3101": ("سرمایه", "equity"), "3102": ("تراز افتتاحیه", "equity"),
    "4101": ("فروش کالا", "income"), "4102": ("درآمد حمل", "income"), "4103": ("برگشت از فروش و تخفیفات", "income"),
    "5101": ("بهای تمام‌شده کالای فروش‌رفته", "expense"), "5102": ("کسری و اضافی انبار", "expense"),
    "5201": ("هزینه‌های عمومی و اداری", "expense"),
}
RECEIVABLE, CASH, BANK, CHECKS = "1103", "1101", "1102", "1104"


def seed_accounts():
    for code, (name, kind) in SYSTEM_ACCOUNTS.items():
        ChartOfAccount.objects.get_or_create(code=code, defaults={"name": name, "account_type": kind, "is_system": True})


def period_for(date):
    period = AccountingPeriod.objects.filter(start_date__lte=date, end_date__gte=date).first()
    if period is None:
        year = jalali_year(date)
        start, end = jalali_year_range(year)
        period, _ = AccountingPeriod.objects.get_or_create(start_date=start, defaults={"name": f"سال مالی {year}", "end_date": end})
    # Shared with close_period, which takes the exclusive lock.
    period = AccountingPeriod.objects.select_for_update().get(pk=period.pk)
    if period.is_closed:
        raise BusinessError(f"دورهٔ «{period.name}» بسته شده است و سند جدید نمی‌پذیرد.", "period_closed")
    return period


@transaction.atomic
def post_entry(entry_type, description, lines, *, source_key, reference="", user=None, date=None, reversal_of=None):
    """
    lines: (account_code, debit, credit, customer[, bank_account[, text]]). Zero lines are dropped.
    source_key identifies the business event, so the same event can never be posted twice.
    Lines that touch a customer must go through finance.services.post_customer_entry.
    """
    rows = []
    for line in lines:
        code, debit, credit, customer, bank, text = (*line, None, "")[:6] if len(line) < 6 else line
        debit, credit = Decimal(debit), Decimal(credit)
        if debit or credit:
            rows.append((code, debit, credit, customer, bank, text or ""))
    if not rows:
        return None
    debit, credit = sum(r[1] for r in rows), sum(r[2] for r in rows)
    if debit != credit:
        raise BusinessError("سند تراز نیست: جمع بدهکار و بستانکار برابر نیستند.", "unbalanced")
    if any(r[1] < 0 or r[2] < 0 or (r[1] and r[2]) for r in rows):
        raise BusinessError("هر ردیف سند باید فقط بدهکار یا فقط بستانکار و مثبت باشد.")
    if JournalEntry.objects.filter(source_key=source_key).exists():
        raise ConflictError("سند این عملیات قبلاً ثبت شده است.", "duplicate_posting")
    accounts = {a.code: a for a in ChartOfAccount.objects.filter(code__in={r[0] for r in rows}, is_active=True)}
    for row in rows:
        if row[0] not in accounts:
            raise BusinessError(f"حساب {row[0]} تعریف نشده یا غیرفعال است.")
        if row[0] == RECEIVABLE and row[3] is None:
            raise BusinessError("ردیف حساب‌های دریافتنی باید مشتری داشته باشد.")
        if row[0] == BANK and row[4] is None:
            raise BusinessError("ردیف بانک باید حساب بانکی داشته باشد.")
    date = date or timezone.localdate()
    entry = JournalEntry.objects.create(
        number=next_number("JE"), date=date, entry_type=entry_type, description=description[:300], reference=reference,
        source_key=source_key, period=period_for(date), total=debit, created_by=user, reversal_of=reversal_of)
    JournalEntryLine.objects.bulk_create([
        JournalEntryLine(entry=entry, account=accounts[c], debit=d, credit=k, customer=cu, bank_account=b, description=t)
        for c, d, k, cu, b, t in rows])
    entry.status = JournalEntry.Status.POSTED
    entry.save(update_fields=["status"])
    audit("journal.post", entry, new={"number": entry.number, "type": entry_type, "total": debit, "reference": reference}, user=user)
    return entry


@transaction.atomic
def set_period_closed(period_id, closed: bool, user):
    period = AccountingPeriod.objects.select_for_update().get(pk=period_id)
    if period.is_closed == closed:
        raise BusinessError("وضعیت دوره تغییری نکرده است.")
    period.is_closed, period.closed_by, period.closed_at = closed, user if closed else None, timezone.now() if closed else None
    period.save()
    audit("period.close" if closed else "period.reopen", period, new={"is_closed": closed})
    return period


def bank_balances() -> dict:
    from django.db.models import F, Sum

    rows = JournalEntryLine.objects.filter(entry__status="posted", bank_account__isnull=False).order_by().values("bank_account").annotate(
        total=Sum(F("debit") - F("credit")))
    return {r["bank_account"]: r["total"] for r in rows}


__all__ = ["BankAccount", "post_entry", "seed_accounts", "set_period_closed", "bank_balances"]
