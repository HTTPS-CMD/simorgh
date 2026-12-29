from django.db import models
from django.db.models import F, Q

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile
from apps.products.models import Product
from apps.system_settings.models import FileAttachment


class Campaign(TimeStampedModel):
    class Audience(models.TextChoices):
        ALL = "all", "همه مشتریان"
        RETAILER = "retailer", "فروشندگان"
        TECHNICIAN = "technician", "تعمیرکاران"
        CUSTOMERS = "customers", "مشتریان مشخص"

    class Scope(models.TextChoices):
        ALL = "all", "همه محصولات"
        PRODUCTS = "products", "محصولات انتخابی"
        BRANDS = "brands", "برندهای انتخابی"
        CATEGORIES = "categories", "دسته‌های انتخابی"

    title = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField(null=True, blank=True)
    audience = models.CharField(max_length=12, choices=Audience.choices, default=Audience.ALL)
    scope = models.CharField(max_length=12, choices=Scope.choices, default=Scope.ALL)
    min_order_amount = money_field("حداقل مبلغ سفارش", default=0)
    is_active = models.BooleanField(default=True)
    products = models.ManyToManyField(Product, through="CampaignProduct", blank=True, related_name="campaigns")
    brands = models.ManyToManyField(Brand, blank=True, related_name="+")
    categories = models.ManyToManyField(Category, blank=True, related_name="+")
    customers = models.ManyToManyField(CustomerProfile, blank=True, related_name="+")

    class Meta:
        ordering = ["-id"]
        constraints = [models.CheckConstraint(condition=Q(ends_at=None) | Q(ends_at__gt=F("starts_at")), name="campaign_dates_ordered")]

    def __str__(self):
        return self.title


class CampaignProduct(models.Model):
    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE)
    product = models.ForeignKey(Product, on_delete=models.CASCADE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["campaign", "product"], name="uniq_campaign_product")]

    def __str__(self):
        return f"{self.campaign_id}:{self.product_id}"


class DiscountRule(models.Model):
    """Several rules with growing min_quantity make a volume discount."""

    class Kind(models.TextChoices):
        PERCENT = "percent", "درصدی"
        AMOUNT = "amount", "مبلغی (ریال برای هر واحد)"

    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE, related_name="rules")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    value = models.DecimalField(max_digits=20, decimal_places=2)
    min_quantity = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["min_quantity"]
        constraints = [
            models.UniqueConstraint(fields=["campaign", "min_quantity"], name="uniq_rule_quantity"),
            models.CheckConstraint(condition=Q(value__gt=0) & (~Q(kind="percent") | Q(value__lte=100)), name="rule_value_valid"),
        ]

    def __str__(self):
        return f"{self.kind} {self.value} >= {self.min_quantity}"
