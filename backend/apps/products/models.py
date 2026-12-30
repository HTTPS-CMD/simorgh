from django.conf import settings
from django.contrib.postgres.indexes import GinIndex
from django.db import models

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment
from apps.vehicles.models import VehicleModel


class Product(TimeStampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "فعال"
        INACTIVE = "inactive", "غیرفعال"
        DISCONTINUED = "discontinued", "توقف عرضه"

    class Supply(models.TextChoices):
        STOCK = "stock", "بر اساس موجودی انبار"
        AVAILABLE = "available", "موجود، بدون شمارش"
        UNAVAILABLE = "unavailable", "ناموجود"

    name = models.CharField(max_length=200)
    sku = models.CharField("کد محصول", max_length=60, unique=True)
    brand = models.ForeignKey(Brand, on_delete=models.PROTECT, related_name="products")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    part_type = models.CharField("نوع قطعه", max_length=100, blank=True)
    unit = models.CharField(max_length=20, default="عدد")
    technical_code = models.CharField("مشخصهٔ فنی", max_length=60, blank=True)
    pack_info = models.CharField("تعداد در بسته", max_length=60, blank=True)
    # A supplier's price list says "available" without a number. Such goods are sold without touching the warehouse.
    supply = models.CharField(max_length=12, choices=Supply.choices, default=Supply.STOCK)
    description = models.TextField(blank=True)
    min_order_quantity = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=14, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    is_featured = models.BooleanField(default=False)
    vehicles = models.ManyToManyField(VehicleModel, through="ProductVehicle", related_name="products")
    parsian_code = models.CharField(max_length=60, unique=True, null=True, blank=True)
    last_inventory_sync = models.DateTimeField(null=True, blank=True)
    search_text = models.TextField(blank=True, editable=False)

    class Meta:
        ordering = ["-id"]
        indexes = [
            GinIndex(fields=["search_text"], name="product_search_trgm", opclasses=["gin_trgm_ops"]),
            models.Index(fields=["status", "category"]),
            models.Index(fields=["status", "brand"]),
        ]
        constraints = [models.CheckConstraint(condition=models.Q(min_order_quantity__gte=1), name="product_min_order_positive")]

    def __str__(self):
        return f"{self.sku} {self.name}"

    def shortage(self, quantity):
        """Why this quantity cannot be sold, or None. Needs the annotation of selectors.with_stock."""
        if self.supply == self.Supply.AVAILABLE:
            return None
        if self.supply == self.Supply.UNAVAILABLE:
            return "این کالا فعلاً ناموجود است."
        return f"موجودی قابل فروش {self.available_quantity} {self.unit} است." if quantity > self.available_quantity else None


class ProductBarcode(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="barcodes")
    code = models.CharField(max_length=60, unique=True)

    def __str__(self):
        return self.code


class ProductImage(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    file = models.ForeignKey(FileAttachment, on_delete=models.PROTECT, related_name="+")
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return f"image {self.product_id}"


class ProductVehicle(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    vehicle = models.ForeignKey(VehicleModel, on_delete=models.PROTECT)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["product", "vehicle"], name="uniq_product_vehicle")]

    def __str__(self):
        return f"{self.product_id}:{self.vehicle_id}"


class ImportBatch(TimeStampedModel):
    class Status(models.TextChoices):
        PREVIEW = "preview", "پیش‌نمایش"
        COMMITTED = "committed", "ثبت‌شده"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    filename = models.CharField(max_length=200)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PREVIEW)
    rows = models.JSONField(default=list)
    summary = models.JSONField(default=dict)
    options = models.JSONField(default=dict)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.filename
