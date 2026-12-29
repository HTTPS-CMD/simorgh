from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel
from apps.orders.models import Order
from apps.products.models import Product


class IntegrationConfig(TimeStampedModel):
    """One row per external system. Holds no secrets in clear text."""

    class StockStrategy(models.TextChoices):
        ORDER = "order", "روش A: رزرو در پارسیان هنگام تأیید سفارش"
        DELIVERY = "delivery", "روش B: کسر هنگام فاکتور یا حواله خروج"

    code = models.CharField(max_length=20, unique=True, default="parsian")
    is_enabled = models.BooleanField(default=False)
    adapter = models.CharField(max_length=20, default="unconfigured")
    endpoint = models.CharField("نشانی اتصال", max_length=250, blank=True)
    username = models.CharField(max_length=80, blank=True)
    encrypted_secret = models.TextField(blank=True)
    software_version = models.CharField("نسخه پارسیان", max_length=60, blank=True)
    timeout_seconds = models.PositiveSmallIntegerField(default=20)
    sync_interval_minutes = models.PositiveIntegerField(default=30)
    max_retries = models.PositiveSmallIntegerField(default=6)
    stock_strategy = models.CharField(max_length=10, choices=StockStrategy.choices, default=StockStrategy.DELIVERY)
    apply_inventory = models.BooleanField("اعمال خودکار موجودی پارسیان", default=False)
    last_health_at = models.DateTimeField(null=True)
    last_health_ok = models.BooleanField(null=True)
    last_health_message = models.CharField(max_length=300, blank=True)
    last_sync_at = models.DateTimeField(null=True)

    def __str__(self):
        return self.code


class IntegrationMapping(TimeStampedModel):
    """Manual link between an external product code and a local product. Never made from names."""

    external_code = models.CharField(max_length=60, unique=True)
    external_name = models.CharField(max_length=200, blank=True)
    product = models.OneToOneField(Product, on_delete=models.CASCADE, related_name="integration_mapping")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.external_code} → {self.product_id}"


class IntegrationJob(TimeStampedModel):
    class Kind(models.TextChoices):
        ORDER_CREATE = "order_create", "ثبت سفارش"
        ORDER_UPDATE = "order_update", "اصلاح سفارش"
        ORDER_CANCEL = "order_cancel", "لغو سفارش"
        DELIVERY = "delivery", "حواله خروج"

    class Status(models.TextChoices):
        PENDING = "pending", "در صف"
        RUNNING = "running", "در حال اجرا"
        DONE = "done", "موفق"
        FAILED = "failed", "ناموفق"

    kind = models.CharField(max_length=14, choices=Kind.choices)
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="integration_jobs")
    idempotency_key = models.CharField(max_length=80, unique=True)
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING, db_index=True)
    retry_count = models.PositiveSmallIntegerField(default=0)
    next_run_at = models.DateTimeField(db_index=True)
    started_at = models.DateTimeField(null=True)
    finished_at = models.DateTimeField(null=True)
    last_error = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.idempotency_key


class IntegrationDocumentReference(TimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="external_documents")
    kind = models.CharField(max_length=14)
    external_id = models.CharField(max_length=80)
    idempotency_key = models.CharField(max_length=80, unique=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.external_id


class IntegrationLog(models.Model):
    job = models.ForeignKey(IntegrationJob, null=True, on_delete=models.CASCADE, related_name="logs")
    operation = models.CharField(max_length=40)
    success = models.BooleanField()
    message = models.CharField(max_length=500, blank=True)
    duration_ms = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.operation} {self.success}"


class SyncHistory(models.Model):
    trigger = models.CharField(max_length=10)  # manual | schedule
    success = models.BooleanField(null=True)
    received = models.PositiveIntegerField(default=0)
    matched = models.PositiveIntegerField(default=0)
    updated = models.PositiveIntegerField(default=0)
    discrepancies = models.PositiveIntegerField(default=0)
    error = models.CharField(max_length=500, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"sync {self.pk}"


class Discrepancy(TimeStampedModel):
    class Kind(models.TextChoices):
        MISSING_LOCAL = "missing_local", "در سایت وجود ندارد"
        MISSING_REMOTE = "missing_remote", "در پارسیان وجود ندارد"
        QUANTITY = "quantity", "اختلاف موجودی"
        BLOCKED = "blocked", "اعمال نشد"

    kind = models.CharField(max_length=16, choices=Kind.choices)
    external_code = models.CharField(max_length=60)
    external_name = models.CharField(max_length=200, blank=True)
    product = models.ForeignKey(Product, null=True, on_delete=models.CASCADE, related_name="+")
    local_quantity = models.IntegerField(null=True)
    remote_quantity = models.IntegerField(null=True)
    note = models.CharField(max_length=300, blank=True)
    is_open = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["-id"]
        constraints = [models.UniqueConstraint(fields=["kind", "external_code"], condition=Q(is_open=True), name="uniq_open_discrepancy")]

    def __str__(self):
        return f"{self.kind} {self.external_code}"
