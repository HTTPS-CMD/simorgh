from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.common.models import TimeStampedModel
from apps.products.models import Product


class Warehouse(TimeStampedModel):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100)
    address = models.CharField(max_length=300, blank=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-is_default", "id"]
        constraints = [models.UniqueConstraint(fields=["is_default"], condition=Q(is_default=True), name="one_default_warehouse")]

    def __str__(self):
        return self.name


class Inventory(TimeStampedModel):
    """Current balance. Quantities are only written by inventory.services together with a StockMovement."""

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="inventories")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="inventories")
    physical = models.PositiveIntegerField(default=0)
    reserved = models.PositiveIntegerField(default=0)
    safety_stock = models.PositiveIntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=0)
    average_cost = models.DecimalField(max_digits=20, decimal_places=4, default=0)

    class Meta:
        ordering = ["product_id", "id"]
        constraints = [
            models.UniqueConstraint(fields=["product", "warehouse"], name="uniq_inventory"),
            models.CheckConstraint(condition=Q(reserved__lte=F("physical")), name="reserved_within_physical"),
        ]

    def __str__(self):
        return f"{self.product_id}@{self.warehouse_id}: {self.physical}"

    @property
    def available(self):
        return max(0, self.physical - self.reserved - self.safety_stock)


class StockMovement(models.Model):
    """Append-only. A database trigger rejects UPDATE and DELETE."""

    class Type(models.TextChoices):
        RECEIPT = "receipt", "ورود کالا"
        ISSUE = "issue", "خروج کالا"
        ADJUSTMENT = "adjustment", "اصلاح موجودی"
        RESERVE = "reserve", "رزرو"
        RELEASE = "release", "آزادسازی رزرو"
        SHIPMENT = "shipment", "خروج فروش"
        RETURN = "return", "برگشت از فروش"
        SYNC = "sync", "همگام‌سازی پارسیان"

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="movements")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="movements")
    movement_type = models.CharField(max_length=12, choices=Type.choices, db_index=True)
    quantity = models.IntegerField(help_text="تغییر علامت‌دار؛ در رزرو و آزادسازی روی مقدار رزروشده اثر دارد")
    physical_after = models.PositiveIntegerField()
    reserved_after = models.PositiveIntegerField()
    unit_cost = models.DecimalField(max_digits=20, decimal_places=4, default=0)
    reference = models.CharField(max_length=60, blank=True, db_index=True)
    order = models.ForeignKey("orders.Order", null=True, on_delete=models.PROTECT, related_name="stock_movements")
    employee = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    description = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-id"]
        indexes = [models.Index(fields=["product", "-id"])]

    def __str__(self):
        return f"{self.movement_type} {self.quantity}"


class StockReservation(TimeStampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "فعال"
        RELEASED = "released", "آزادشده"
        CONSUMED = "consumed", "خارج‌شده"

    order = models.ForeignKey("orders.Order", on_delete=models.PROTECT, related_name="reservations")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="reservations")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="+")
    quantity = models.PositiveIntegerField()
    unit_cost = models.DecimalField(max_digits=20, decimal_places=4, default=0)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE, db_index=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.order_id}:{self.product_id} x{self.quantity}"


class InventoryAdjustment(models.Model):
    number = models.CharField(max_length=30, unique=True)
    inventory = models.ForeignKey(Inventory, on_delete=models.PROTECT, related_name="adjustments")
    quantity_before = models.PositiveIntegerField()
    quantity_after = models.PositiveIntegerField()
    reason = models.CharField(max_length=300)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.number
