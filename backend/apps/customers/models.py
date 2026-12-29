from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment


class Province(models.Model):
    code = models.CharField(max_length=10, unique=True)  # ISO 3166-2
    name = models.CharField(max_length=60, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class CustomerType(models.TextChoices):
    RETAILER = "retailer", "فروشنده"
    TECHNICIAN = "technician", "تعمیرکار"


class CustomerProfile(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار تأیید"
        ACTIVE = "active", "فعال"
        REJECTED = "rejected", "رد شده"
        SUSPENDED = "suspended", "تعلیق‌شده"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="customer")
    code = models.CharField(max_length=30, unique=True)
    customer_type = models.CharField(max_length=12, choices=CustomerType.choices, blank=True, db_index=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING, db_index=True)
    business_name = models.CharField(max_length=150)
    activity_type = models.CharField(max_length=120)
    national_id = models.CharField(max_length=11, db_index=True)
    province = models.ForeignKey(Province, on_delete=models.PROTECT, related_name="customers")
    city = models.CharField(max_length=80)
    address = models.TextField(max_length=500)
    postal_code = models.CharField(max_length=10, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True, help_text="یادداشت داخلی")
    sales_rep = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.business_name} ({self.code})"

    @property
    def is_approved(self):
        return self.status == self.Status.ACTIVE and bool(self.customer_type) and self.user.is_active


class RegistrationRequest(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار بررسی"
        UNDER_REVIEW = "under_review", "در حال بررسی"
        APPROVED = "approved", "تأییدشده"
        REJECTED = "rejected", "ردشده"
        SUSPENDED = "suspended", "معلق"

    customer = models.OneToOneField(CustomerProfile, on_delete=models.PROTECT, related_name="registration")
    status = models.CharField(max_length=14, choices=Status.choices, default=Status.PENDING, db_index=True)
    requested_type = models.CharField(max_length=12, choices=CustomerType.choices)
    description = models.TextField(blank=True, max_length=2000)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"registration {self.pk}"


class RegistrationHistory(models.Model):
    request = models.ForeignKey(RegistrationRequest, on_delete=models.PROTECT, related_name="history")
    from_status = models.CharField(max_length=14, blank=True)
    to_status = models.CharField(max_length=14, choices=RegistrationRequest.Status.choices)
    note = models.CharField(max_length=500, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.from_status} → {self.to_status}"


class CustomerDocument(models.Model):
    class Kind(models.TextChoices):
        IDENTITY = "identity", "مدرک هویتی"
        LICENSE = "license", "جواز کسب"
        STORE_PHOTO = "store_photo", "تصویر محل کار"
        OTHER = "other", "سایر"

    customer = models.ForeignKey(CustomerProfile, on_delete=models.PROTECT, related_name="documents")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    file = models.ForeignKey(FileAttachment, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.kind} {self.customer_id}"
