import re
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounting.models import BankAccount
from apps.common.crypto import decrypt, encrypt
from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile
from apps.orders.models import Order
from apps.payments.models import Payment
from apps.system_settings.models import FileAttachment

from .banking import BANK_CHOICES, BANKS

CARD = "card_to_card"
PAYSTAR = "paystar"


class PaymentMethod(TimeStampedModel):
    class Location(models.TextChoices):
        IRAN = "iran", "سرور ایران"
        ABROAD = "abroad", "سرور خارج"

    code = models.CharField(max_length=20, unique=True)
    title = models.CharField("عنوان", max_length=60)
    description = models.CharField("توضیح", max_length=200, blank=True)
    is_enabled = models.BooleanField("فعال", default=False)
    sort_order = models.PositiveSmallIntegerField(default=0)
    min_amount = money_field("حداقل مبلغ", null=True)
    max_amount = money_field("حداکثر مبلغ", null=True)
    bank_account = models.ForeignKey(BankAccount, null=True, on_delete=models.PROTECT, related_name="+", verbose_name="حساب تسویه")
    server_location = models.CharField("محل سرور", max_length=8, choices=Location.choices, default=Location.IRAN)
    encrypted_gateway_id = models.TextField(blank=True)
    encrypted_sign_key = models.TextField(blank=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.code

    @property
    def gateway_id(self):
        return decrypt(self.encrypted_gateway_id)

    @gateway_id.setter
    def gateway_id(self, value):
        self.encrypted_gateway_id = encrypt(value)

    @property
    def sign_key(self):
        return decrypt(self.encrypted_sign_key)

    @sign_key.setter
    def sign_key(self, value):
        self.encrypted_sign_key = encrypt(value)


class PaymentCard(TimeStampedModel):
    class Style(models.TextChoices):
        BRAND = "brand", "رنگ اصلی سایت"
        ACCENT = "accent", "رنگ دوم سایت"
        LIGHT = "light", "روشن"
        CUSTOM = "custom", "رنگ دلخواه"

    number = models.CharField("شماره کارت", max_length=16)
    holder_name = models.CharField("صاحب کارت", max_length=80)
    bank = models.CharField("بانک", max_length=20, choices=BANK_CHOICES, default="other")
    iban = models.CharField("شبا", max_length=26, blank=True)
    style = models.CharField("ظاهر کارت", max_length=10, choices=Style.choices, default=Style.BRAND)
    color = models.CharField("رنگ دلخواه", max_length=7, blank=True)
    is_active = models.BooleanField("فعال", default=True)
    instructions = models.TextField("راهنمای پرداخت", max_length=600, blank=True)
    deadline_minutes = models.PositiveIntegerField("مهلت پرداخت (دقیقه)", default=60)
    sort_order = models.PositiveSmallIntegerField(default=0)
    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name="cards", verbose_name="حساب بانکی مقصد")

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [models.UniqueConstraint(fields=["number"], name="uniq_payment_card")]

    def __str__(self):
        return self.masked

    @property
    def masked(self):
        return re.sub(r"^(\d{6})\d+(\d{4})$", r"\1******\2", self.number)

    def public(self) -> dict:
        """What the customer sees. The same shape feeds the card component in the panel and at checkout."""
        return {"id": self.pk, "number": self.number, "holder_name": self.holder_name, "bank": self.bank, "bank_name": BANKS[self.bank][0],
                "iban": self.iban, "style": self.style, "color": self.color, "instructions": self.instructions,
                "deadline_minutes": self.deadline_minutes}


class PaymentTransaction(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار پرداخت"
        AWAITING_REVIEW = "awaiting_review", "در انتظار بررسی"
        PAID = "paid", "پرداخت‌شده"
        FAILED = "failed", "ناموفق"
        CANCELED = "canceled", "لغوشده"
        REJECTED = "rejected", "ردشده"
        EXPIRED = "expired", "منقضی‌شده"

    OPEN = [Status.PENDING, Status.AWAITING_REVIEW]

    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    number = models.CharField(max_length=30, unique=True)
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="transactions")
    customer = models.ForeignKey(CustomerProfile, on_delete=models.PROTECT, related_name="transactions")
    method = models.CharField(max_length=20, choices=[(CARD, "کارت به کارت"), (PAYSTAR, "پی‌استار")], db_index=True)
    amount = money_field()
    currency = models.CharField(max_length=3, default="IRR")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True)
    payment = models.OneToOneField(Payment, null=True, on_delete=models.PROTECT, related_name="transaction")
    bank_account = models.ForeignKey(BankAccount, null=True, on_delete=models.PROTECT, related_name="+")
    expires_at = models.DateTimeField(null=True)
    paid_at = models.DateTimeField(null=True)
    tracking_code = models.CharField(max_length=80, blank=True, db_index=True)
    masked_card = models.CharField(max_length=25, blank=True)
    message = models.CharField(max_length=300, blank=True)

    # Gateway
    gateway_order_id = models.CharField(max_length=50, null=True, unique=True)
    gateway_ref = models.CharField(max_length=100, null=True, unique=True)
    encrypted_token = models.TextField(blank=True)
    encrypted_callback = models.TextField(blank=True)
    server_location = models.CharField(max_length=8, choices=PaymentMethod.Location.choices, blank=True)
    raw_response = models.JSONField(default=dict)
    verifying_at = models.DateTimeField(null=True)
    verify_sent_at = models.DateTimeField(null=True)
    verified_at = models.DateTimeField(null=True)
    checks = models.PositiveSmallIntegerField(default=0)
    next_check_at = models.DateTimeField(null=True, db_index=True)
    needs_attention = models.BooleanField(default=False)

    # Card to card
    card = models.ForeignKey(PaymentCard, null=True, on_delete=models.SET_NULL, related_name="transactions")
    card_snapshot = models.JSONField(null=True)
    payer_last4 = models.CharField(max_length=4, blank=True)
    payer_paid_at = models.DateTimeField(null=True)
    receipt = models.ForeignKey(FileAttachment, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="transaction_amount_positive"),
            models.UniqueConstraint(fields=["order"], name="uniq_open_transaction", condition=Q(status__in=["pending", "awaiting_review"])),
        ]

    def __str__(self):
        return self.number
