from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounting.models import BankAccount
from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile
from apps.orders.models import Order
from apps.payments.models import Payment
from apps.system_settings.models import FileAttachment


class Check(TimeStampedModel):
    class Status(models.TextChoices):
        RECEIVED = "received", "دریافت‌شده"
        PENDING = "pending_verification", "در انتظار تأیید"
        APPROVED = "approved", "تأییدشده"
        DEPOSITED = "deposited", "واگذارشده به بانک"
        CLEARED = "cleared", "وصول‌شده"
        BOUNCED = "bounced", "برگشت‌خورده"
        REJECTED = "rejected", "ردشده"
        RETURNED = "returned", "عودت‌داده‌شده"

    OUTSTANDING = [Status.APPROVED, Status.DEPOSITED]

    number = models.CharField("شماره چک", max_length=40)
    sayad_id = models.CharField("شناسه صیادی", max_length=16, blank=True)
    amount = money_field()
    bank = models.CharField(max_length=60)
    branch = models.CharField(max_length=80, blank=True)
    issuer_name = models.CharField(max_length=120)
    due_date = models.DateField(db_index=True)
    customer = models.ForeignKey(CustomerProfile, on_delete=models.PROTECT, related_name="checks")
    order = models.ForeignKey(Order, null=True, blank=True, on_delete=models.PROTECT, related_name="checks")
    image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.RECEIVED, db_index=True)
    description = models.CharField(max_length=300, blank=True)
    payment = models.OneToOneField(Payment, null=True, on_delete=models.PROTECT, related_name="check_document")
    bank_account = models.ForeignKey(BankAccount, null=True, on_delete=models.PROTECT, related_name="+")
    reminded_at = models.DateTimeField(null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["due_date", "id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="check_amount_positive"),
            models.UniqueConstraint(fields=["bank", "number"], condition=~Q(status__in=["rejected", "returned"]), name="uniq_live_check"),
        ]

    def __str__(self):
        return f"{self.bank} {self.number}"


class CheckStatusHistory(models.Model):
    check_document = models.ForeignKey(Check, on_delete=models.PROTECT, related_name="history")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20, choices=Check.Status.choices)
    note = models.CharField(max_length=300, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.from_status} → {self.to_status}"
