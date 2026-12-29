import secrets

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel, money_field
from apps.customers.models import CustomerProfile
from apps.orders.models import Order, OrderItem
from apps.payments.models import Payment


def new_token():
    return secrets.token_urlsafe(32)


class Invoice(TimeStampedModel):
    """
    One table for the five sales documents. company and customer_data are snapshots taken at issue time, so a printed
    document never changes. A trigger blocks deletion and changes to the amounts.
    """

    class Type(models.TextChoices):
        PROFORMA = "proforma", "پیش‌فاکتور"
        SALES = "sales", "فاکتور فروش"
        RECEIPT = "receipt", "رسید پرداخت"
        CREDIT_NOTE = "credit_note", "اعتبارنامه"
        RETURN = "return", "برگشت از فروش"

    class Status(models.TextChoices):
        ISSUED = "issued", "صادرشده"
        SUPERSEDED = "superseded", "جایگزین‌شده"

    number = models.CharField(max_length=30, unique=True)
    document_type = models.CharField(max_length=12, choices=Type.choices, db_index=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ISSUED)
    customer = models.ForeignKey(CustomerProfile, on_delete=models.PROTECT, related_name="invoices")
    order = models.ForeignKey(Order, null=True, on_delete=models.PROTECT, related_name="invoices")
    payment = models.OneToOneField(Payment, null=True, on_delete=models.PROTECT, related_name="receipt_document")
    original = models.ForeignKey("self", null=True, on_delete=models.PROTECT, related_name="corrections")
    issued_on = models.DateField(db_index=True)
    company = models.JSONField(default=dict)
    customer_data = models.JSONField(default=dict)
    subtotal = money_field(default=0)
    discount_total = money_field(default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_total = money_field(default=0)
    shipping_cost = money_field(default=0)
    total = money_field()
    paid_at_issue = money_field(default=0)
    note = models.CharField(max_length=500, blank=True)
    share_token = models.CharField(max_length=60, unique=True, default=new_token)
    share_expires_at = models.DateTimeField(null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(fields=["order"], condition=Q(document_type="sales"), name="one_sales_invoice_per_order"),
            models.CheckConstraint(condition=Q(total__gte=0), name="invoice_total_valid"),
        ]

    def __str__(self):
        return self.number


class InvoiceItem(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="items")
    order_item = models.ForeignKey(OrderItem, null=True, on_delete=models.SET_NULL, related_name="+")
    name = models.CharField(max_length=200)
    sku = models.CharField(max_length=60)
    unit = models.CharField(max_length=20)
    quantity = models.PositiveIntegerField()
    list_price = money_field()
    unit_discount = money_field(default=0)
    unit_price = money_field()
    line_total = money_field()

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.sku} x{self.quantity}"
