import uuid

from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedModel


class SystemSetting(models.Model):
    key = models.CharField(max_length=60, unique=True)
    value = models.JSONField(null=True)
    encrypted_value = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.key


def upload_path(instance, filename):
    return f"{instance.kind}/{instance.id.hex[:2]}/{instance.id.hex}{instance.extension}"


class FileAttachment(models.Model):
    class Kind(models.TextChoices):
        PUBLIC_IMAGE = "public_image", "تصویر عمومی"
        CUSTOMER_DOCUMENT = "customer_document", "مدرک مشتری"
        RECEIPT = "receipt", "رسید پرداخت"
        CHECK = "check", "تصویر چک"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=30, choices=Kind.choices)
    file = models.FileField(upload_to=upload_path, max_length=200)
    extension = models.CharField(max_length=6)
    original_name = models.CharField(max_length=200)
    mime_type = models.CharField(max_length=60)
    size = models.PositiveIntegerField()
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="files")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.original_name

    @property
    def url(self):
        return f"/api/files/{self.id}/"


class ContactMessage(TimeStampedModel):
    name = models.CharField(max_length=120)
    mobile = models.CharField(max_length=11)
    subject = models.CharField(max_length=150)
    message = models.TextField(max_length=3000)
    is_handled = models.BooleanField(default=False)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.subject
