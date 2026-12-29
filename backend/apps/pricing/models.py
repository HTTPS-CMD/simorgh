from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile
from apps.products.models import Product


class PriceTier(models.TextChoices):
    BASE = "base", "قیمت پایه"
    RETAILER = "retailer", "قیمت فروشنده"
    TECHNICIAN = "technician", "قیمت تعمیرکار"


class ProductPrice(TimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="prices")
    tier = models.CharField(max_length=12, choices=PriceTier.choices)
    amount = money_field("ریال")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["product", "tier"], name="uniq_product_tier"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="product_price_positive"),
        ]

    def __str__(self):
        return f"{self.product_id} {self.tier} {self.amount}"


class CustomerPrice(TimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="customer_prices")
    customer = models.ForeignKey(CustomerProfile, on_delete=models.CASCADE, related_name="special_prices")
    amount = money_field("ریال")
    valid_until = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(fields=["product", "customer"], name="uniq_customer_price"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="customer_price_positive"),
        ]

    def __str__(self):
        return f"{self.product_id}/{self.customer_id}: {self.amount}"


class PriceHistory(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="price_history")
    tier = models.CharField(max_length=12, choices=PriceTier.choices)
    old_amount = money_field(null=True)
    new_amount = money_field(null=True)
    reason = models.CharField(max_length=200, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.product_id} {self.tier}"
