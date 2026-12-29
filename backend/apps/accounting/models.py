from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile


class ChartOfAccount(models.Model):
    class Type(models.TextChoices):
        ASSET = "asset", "دارایی"
        LIABILITY = "liability", "بدهی"
        EQUITY = "equity", "سرمایه"
        INCOME = "income", "درآمد"
        EXPENSE = "expense", "هزینه"

    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=120)
    account_type = models.CharField(max_length=10, choices=Type.choices)
    is_system = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} {self.name}"


class BankAccount(TimeStampedModel):
    title = models.CharField(max_length=100)
    bank_name = models.CharField(max_length=60)
    holder_name = models.CharField(max_length=120, blank=True)
    account_number = models.CharField(max_length=40, blank=True)
    iban = models.CharField("شبا", max_length=26, blank=True)
    card_number = models.CharField(max_length=16, blank=True)
    show_to_customers = models.BooleanField("نمایش به مشتری برای واریز", default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.title


class AccountingPeriod(models.Model):
    name = models.CharField(max_length=60, unique=True)
    start_date = models.DateField(unique=True)
    end_date = models.DateField()
    is_closed = models.BooleanField(default=False)
    closed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    closed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-start_date"]
        constraints = [models.CheckConstraint(condition=Q(end_date__gt=F("start_date")), name="period_dates_ordered")]

    def __str__(self):
        return self.name


class JournalEntry(models.Model):
    """Posted entries are immutable. A database trigger enforces this and that debits equal credits."""

    class Status(models.TextChoices):
        DRAFT = "draft", "پیش‌نویس"
        POSTED = "posted", "قطعی"

    number = models.CharField(max_length=30, unique=True)
    date = models.DateField(db_index=True)
    entry_type = models.CharField(max_length=40, db_index=True)
    description = models.CharField(max_length=300)
    reference = models.CharField(max_length=60, blank=True, db_index=True)
    source_key = models.CharField(max_length=120, unique=True, help_text="کلید یکتای رویداد؛ مانع ثبت دوباره می‌شود")
    period = models.ForeignKey(AccountingPeriod, on_delete=models.PROTECT, related_name="entries")
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.DRAFT)
    total = money_field(default=0)
    reversal_of = models.OneToOneField("self", null=True, on_delete=models.PROTECT, related_name="reversed_by")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.number


class JournalEntryLine(models.Model):
    entry = models.ForeignKey(JournalEntry, on_delete=models.PROTECT, related_name="lines")
    account = models.ForeignKey(ChartOfAccount, on_delete=models.PROTECT, related_name="lines")
    customer = models.ForeignKey(CustomerProfile, null=True, on_delete=models.PROTECT, related_name="+")
    bank_account = models.ForeignKey(BankAccount, null=True, on_delete=models.PROTECT, related_name="lines")
    debit = money_field(default=0)
    credit = money_field(default=0)
    description = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(
                condition=(Q(debit__gt=0) & Q(credit=0)) | (Q(credit__gt=0) & Q(debit=0)), name="line_one_sided"),
        ]

    def __str__(self):
        return f"{self.account_id} {self.debit}/{self.credit}"
