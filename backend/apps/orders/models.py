from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile, CustomerType
from apps.products.models import Product


class Cart(TimeStampedModel):
    customer = models.OneToOneField(CustomerProfile, on_delete=models.CASCADE, related_name="cart")

    def __str__(self):
        return f"cart {self.customer_id}"


class CartItem(models.Model):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField()

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["cart", "product"], name="uniq_cart_product"),
            models.CheckConstraint(condition=Q(quantity__gte=1), name="cart_quantity_positive"),
        ]

    def __str__(self):
        return f"{self.product_id} x{self.quantity}"


class Order(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "پیش‌نویس"
        PENDING = "pending_review", "در انتظار بررسی فروش"
        APPROVED = "approved", "تأییدشده"
        REJECTED = "rejected", "ردشده"
        AWAITING_PAYMENT = "awaiting_payment", "در انتظار پرداخت"
        PREPARING = "preparing", "در حال آماده‌سازی"
        READY = "ready", "آماده ارسال"
        SHIPPED = "shipped", "ارسال‌شده"
        DELIVERED = "delivered", "تحویل‌شده"
        CANCELLED = "cancelled", "لغوشده"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "پرداخت‌نشده"
        PENDING = "pending_verification", "در انتظار تأیید پرداخت"
        PARTIAL = "partially_paid", "پرداخت جزئی"
        PAID = "paid", "پرداخت‌شده"
        CREDIT = "credit", "پرداخت اعتباری"
        REFUNDED = "refunded", "بازگشت وجه"

    class PaymentMethod(models.TextChoices):
        CASH = "cash", "نقدی"
        CREDIT = "credit", "اعتباری"

    class Source(models.TextChoices):
        PORTAL = "portal", "پنل مشتری"
        QUICK = "quick", "سفارش سریع"
        STAFF = "staff", "ثبت توسط فروش"

    class SyncStatus(models.TextChoices):
        NOT_REQUIRED = "not_required", "بدون نیاز"
        PENDING = "pending", "در صف"
        SYNCED = "synced", "ثبت‌شده در پارسیان"
        FAILED = "failed", "ناموفق"

    COMMITTED = [Status.APPROVED, Status.AWAITING_PAYMENT, Status.PREPARING, Status.READY, Status.SHIPPED, Status.DELIVERED]

    number = models.CharField(max_length=30, unique=True)
    customer = models.ForeignKey(CustomerProfile, on_delete=models.PROTECT, related_name="orders")
    customer_type = models.CharField(max_length=12, choices=CustomerType.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    payment_status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID, db_index=True)
    payment_method = models.CharField(max_length=6, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    source = models.CharField(max_length=6, choices=Source.choices, default=Source.PORTAL)
    subtotal = money_field(default=0)
    discount_total = money_field(default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_total = money_field(default=0)
    shipping_cost = money_field(default=0)
    total = money_field(default=0)
    paid_amount = money_field(default=0)
    returned_total = money_field(default=0)
    sales_employee = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    finance_employee = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    customer_note = models.TextField(blank=True, max_length=1000)
    shipping_address = models.TextField(blank=True, max_length=600)
    carrier = models.CharField("روش یا شرکت حمل", max_length=100, blank=True)
    tracking_code = models.CharField(max_length=80, blank=True)
    receiver_name = models.CharField(max_length=120, blank=True)
    reject_reason = models.CharField(max_length=500, blank=True)
    submitted_at = models.DateTimeField(null=True, db_index=True)
    approved_at = models.DateTimeField(null=True, db_index=True)
    invoiced_at = models.DateTimeField(null=True)
    shipped_at = models.DateTimeField(null=True)
    delivered_at = models.DateTimeField(null=True)
    parsian_sync_status = models.CharField(max_length=14, choices=SyncStatus.choices, default=SyncStatus.NOT_REQUIRED)
    idempotency_key = models.CharField(max_length=80, null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["-id"]
        indexes = [models.Index(fields=["customer", "-id"]), models.Index(fields=["status", "-id"])]
        constraints = [
            models.UniqueConstraint(fields=["customer", "idempotency_key"], name="uniq_order_request"),
            models.CheckConstraint(condition=Q(total__gte=0) & Q(paid_amount__gte=0), name="order_amounts_valid"),
        ]

    def __str__(self):
        return self.number

    @property
    def payable(self):
        return self.total - self.returned_total

    @property
    def amount_due(self):
        return self.payable - self.paid_amount

    @property
    def payment_cleared(self):
        """True when goods may leave: fully paid, or sold on approved credit."""
        return self.payment_method == self.PaymentMethod.CREDIT or self.payment_status == self.PaymentStatus.PAID


class OrderItem(models.Model):
    """Snapshot of the product and its price at the moment of ordering."""

    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="order_items")
    name = models.CharField(max_length=200)
    sku = models.CharField(max_length=60)
    brand_name = models.CharField(max_length=100)
    unit = models.CharField(max_length=20)
    quantity = models.PositiveIntegerField()
    returned_quantity = models.PositiveIntegerField(default=0)
    list_price = money_field()
    unit_discount = money_field(default=0)
    unit_price = money_field()
    line_total = money_field()
    price_source = models.CharField(max_length=12)
    campaign = models.ForeignKey("campaigns.Campaign", null=True, on_delete=models.SET_NULL, related_name="+")
    campaign_title = models.CharField(max_length=150, blank=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["order", "product"], name="uniq_order_product"),
            models.CheckConstraint(condition=Q(quantity__gte=1) & Q(returned_quantity__lte=models.F("quantity")), name="order_item_quantity_valid"),
        ]

    def __str__(self):
        return f"{self.sku} x{self.quantity}"


class OrderStatusHistory(models.Model):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="history")
    event = models.CharField(max_length=30)
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20, blank=True)
    note = models.CharField(max_length=500, blank=True)
    data = models.JSONField(default=dict)
    is_internal = models.BooleanField(default=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.order_id} {self.event}"


class OrderNote(models.Model):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="notes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    text = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.text[:40]


class OrderChangeRequest(TimeStampedModel):
    class Kind(models.TextChoices):
        QUANTITY = "change_quantity", "تغییر تعداد"
        ADD = "add_item", "افزودن کالا"
        REMOVE = "remove_item", "حذف کالا"
        CANCEL = "cancel", "لغو سفارش"

    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار بررسی"
        APPROVED = "approved", "تأییدشده"
        REJECTED = "rejected", "ردشده"

    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="change_requests")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    items = models.JSONField(default=list, help_text="[{product, name, quantity}]")
    reason = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    response = models.CharField(max_length=500, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    reviewed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-id"]
        constraints = [models.UniqueConstraint(fields=["order"], condition=Q(status="pending"), name="one_pending_change_request")]

    def __str__(self):
        return f"{self.order_id} {self.kind}"
