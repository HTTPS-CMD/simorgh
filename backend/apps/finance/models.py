from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounting.models import JournalEntry
from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile


class CustomerAccount(TimeStampedModel):
    """Running totals of FinancialTransaction. balance > 0 means the customer owes the company."""

    customer = models.OneToOneField(CustomerProfile, on_delete=models.PROTECT, related_name="account")
    opening_balance = money_field(default=0)
    total_debit = money_field(default=0)
    total_credit = money_field(default=0)
    balance = money_field(default=0)
    credit_limit = money_field(default=0)

    class Meta:
        ordering = ["-balance"]
        constraints = [models.CheckConstraint(condition=Q(credit_limit__gte=0), name="credit_limit_not_negative")]

    def __str__(self):
        return f"{self.customer_id}: {self.balance}"


class FinancialTransaction(models.Model):
    """Customer statement line. Append-only, enforced by a database trigger."""

    account = models.ForeignKey(CustomerAccount, on_delete=models.PROTECT, related_name="transactions")
    journal_entry = models.ForeignKey(JournalEntry, on_delete=models.PROTECT, related_name="customer_transactions")
    kind = models.CharField(max_length=40)
    description = models.CharField(max_length=300)
    reference = models.CharField(max_length=60, blank=True)
    debit = money_field(default=0)
    credit = money_field(default=0)
    balance_after = money_field()
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.reference} {self.debit}/{self.credit}"


class CreditLimit(models.Model):
    """History of limit changes; the current value is on CustomerAccount."""

    account = models.ForeignKey(CustomerAccount, on_delete=models.PROTECT, related_name="limit_history")
    old_limit = money_field()
    new_limit = money_field()
    reason = models.CharField(max_length=300)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.old_limit} → {self.new_limit}"


class CreditRequest(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار بررسی"
        APPROVED = "approved", "تأییدشده"
        REJECTED = "rejected", "ردشده"

    customer = models.ForeignKey(CustomerProfile, on_delete=models.PROTECT, related_name="credit_requests")
    requested_limit = money_field()
    approved_limit = money_field(null=True)
    reason = models.TextField(max_length=1000)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    response = models.CharField(max_length=500, blank=True)
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-id"]
        constraints = [models.UniqueConstraint(fields=["customer"], condition=Q(status="pending"), name="one_pending_credit_request")]

    def __str__(self):
        return f"{self.customer_id}: {self.requested_limit}"
