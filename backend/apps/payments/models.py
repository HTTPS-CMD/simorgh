from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounting.models import BankAccount, ChartOfAccount
from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile
from apps.orders.models import Order
from apps.system_settings.models import FileAttachment


class Payment(TimeStampedModel):
    class Direction(models.TextChoices):
        IN = "in", "دریافت"
        OUT = "out", "پرداخت"

    class Method(models.TextChoices):
        CASH = "cash", "نقدی"
        CARD = "card", "کارت به کارت"
        BANK = "bank", "واریز بانکی"
        CHECK = "check", "چک"
        ONLINE = "online", "درگاه اینترنتی"

    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار تأیید"
        APPROVED = "approved", "تأییدشده"
        REJECTED = "rejected", "ردشده"
        REVERSED = "reversed", "برگشت‌خورده"

    number = models.CharField(max_length=30, unique=True)
    direction = models.CharField(max_length=3, choices=Direction.choices, default=Direction.IN, db_index=True)
    customer = models.ForeignKey(CustomerProfile, null=True, on_delete=models.PROTECT, related_name="payments")
    order = models.ForeignKey(Order, null=True, on_delete=models.PROTECT, related_name="payments")
    method = models.CharField(max_length=6, choices=Method.choices)
    amount = money_field()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    bank_account = models.ForeignKey(BankAccount, null=True, on_delete=models.PROTECT, related_name="payments")
    counter_account = models.ForeignKey(ChartOfAccount, null=True, on_delete=models.PROTECT, related_name="+")
    counterparty = models.CharField("فرستنده یا گیرنده", max_length=120, blank=True)
    counterparty_account = models.CharField(max_length=40, blank=True)
    tracking_number = models.CharField(max_length=60, blank=True, db_index=True)
    paid_on = models.DateField()
    receipt = models.ForeignKey(FileAttachment, null=True, on_delete=models.PROTECT, related_name="+")
    description = models.CharField(max_length=300, blank=True)
    idempotency_key = models.CharField(max_length=80, unique=True, null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_at = models.DateTimeField(null=True)
    review_note = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="payment_amount_positive"),
            models.UniqueConstraint(
                fields=["method", "tracking_number"], name="uniq_active_tracking",
                condition=~Q(tracking_number="") & Q(status__in=["pending", "approved"]) & Q(method__in=["card", "bank"])),
        ]

    def __str__(self):
        return self.number


class PaymentAllocation(models.Model):
    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="allocations")
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="allocations")
    amount = money_field()
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="allocation_positive")]

    def __str__(self):
        return f"{self.payment_id}→{self.order_id}: {self.amount}"


class BankTransaction(TimeStampedModel):
    class Type(models.TextChoices):
        DEPOSIT = "deposit", "واریز"
        WITHDRAWAL = "withdrawal", "برداشت"

    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار تأیید"
        VERIFIED = "verified", "تأییدشده"
        REJECTED = "rejected", "ردشده"

    number = models.CharField(max_length=30, unique=True)
    transaction_type = models.CharField(max_length=10, choices=Type.choices)
    amount = money_field()
    transaction_date = models.DateField()
    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name="transactions")
    counterparty = models.CharField(max_length=120, blank=True)
    counterparty_account = models.CharField(max_length=40, blank=True)
    tracking_number = models.CharField(max_length=60, blank=True)
    description = models.CharField(max_length=300, blank=True)
    receipt = models.ForeignKey(FileAttachment, null=True, on_delete=models.PROTECT, related_name="+")
    customer = models.ForeignKey(CustomerProfile, null=True, on_delete=models.PROTECT, related_name="+")
    order = models.ForeignKey(Order, null=True, on_delete=models.PROTECT, related_name="bank_transactions")
    counter_account = models.ForeignKey(ChartOfAccount, null=True, on_delete=models.PROTECT, related_name="+")
    payment = models.OneToOneField(Payment, null=True, on_delete=models.PROTECT, related_name="bank_transaction")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    review_note = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="bank_tx_positive"),
            models.UniqueConstraint(fields=["bank_account", "tracking_number", "transaction_type"], name="uniq_bank_tracking",
                                    condition=~Q(tracking_number="") & ~Q(status="rejected")),
        ]

    def __str__(self):
        return self.number
