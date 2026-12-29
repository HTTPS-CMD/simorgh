from django.http import Http404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.pdf import pdf_response
from apps.common.viewsets import ReadViewSet
from apps.customers.selectors import approved_customer
from apps.orders.models import Order

from . import services
from .models import Invoice, InvoiceItem
from .pdf import render_invoice

PDF = {(200, "application/pdf"): OpenApiTypes.BINARY}


class InvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceItem
        fields = ["id", "order_item", "name", "sku", "unit", "quantity", "list_price", "unit_discount", "unit_price", "line_total"]


class InvoiceSerializer(serializers.ModelSerializer):
    document_type_display = serializers.CharField(source="get_document_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    customer_name = serializers.CharField(source="customer.business_name", read_only=True)
    order_number = serializers.CharField(source="order.number", default=None, read_only=True)
    original_number = serializers.CharField(source="original.number", default=None, read_only=True)
    payment_status = serializers.CharField(source="order.payment_status", default=None, read_only=True)
    payment_status_display = serializers.CharField(source="order.get_payment_status_display", default=None, read_only=True)
    amount_due = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = ["id", "number", "document_type", "document_type_display", "status", "status_display", "customer", "customer_name", "order",
                  "order_number", "original", "original_number", "issued_on", "subtotal", "discount_total", "tax_rate", "tax_total",
                  "shipping_cost", "total", "paid_at_issue", "amount_due", "payment_status", "payment_status_display", "note", "created_at"]

    def get_amount_due(self, obj) -> str | None:
        return str(max(0, obj.order.amount_due)) if obj.document_type == Invoice.Type.SALES else None


class InvoiceDetailSerializer(InvoiceSerializer):
    items = InvoiceItemSerializer(many=True, read_only=True)
    company = serializers.JSONField()
    customer_data = serializers.JSONField()
    corrections = serializers.SerializerMethodField()

    class Meta(InvoiceSerializer.Meta):
        fields = [*InvoiceSerializer.Meta.fields, "items", "company", "customer_data", "corrections"]

    def get_corrections(self, obj) -> list:
        return [{"id": c.pk, "number": c.number, "type": c.get_document_type_display(), "total": str(c.total)} for c in obj.corrections.all()]


BASE = Invoice.objects.select_related("customer", "order", "original", "payment")
FILTERS = {"document_type": ["exact"], "status": ["exact"], "customer": ["exact"], "order": ["exact"], "issued_on": ["gte", "lte"]}


class InvoiceBaseViewSet(ReadViewSet):
    search_fields = ["number", "order__number", "customer__business_name", "customer__code"]
    filterset_fields = FILTERS
    ordering_fields = ["issued_on", "total", "number", "created_at"]

    def get_serializer_class(self):
        return InvoiceDetailSerializer if self.action == "retrieve" else InvoiceSerializer

    @extend_schema(responses=PDF)
    @action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        invoice = self.get_object()
        return pdf_response(render_invoice(invoice), invoice.number)


class IssueInvoiceSerializer(serializers.Serializer):
    order = serializers.PrimaryKeyRelatedField(queryset=Order.objects.all())
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class CreditNoteSerializer(serializers.Serializer):
    amount = serializers.DecimalField(20, 0, min_value=1)
    note = serializers.CharField(max_length=500)


class ReturnItemSerializer(serializers.Serializer):
    order_item = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class ReturnSerializer(serializers.Serializer):
    items = ReturnItemSerializer(many=True, allow_empty=False)
    note = serializers.CharField(max_length=500)
    restock = serializers.BooleanField(default=True)


class ShareSerializer(serializers.Serializer):
    days = serializers.IntegerField(min_value=1, max_value=90, default=14)
    send = serializers.BooleanField(default=False)


class InvoiceViewSet(InvoiceBaseViewSet):
    queryset = BASE.prefetch_related("items", "corrections")
    permission_map = {"list": "invoices.view", "pdf": "invoices.view", "create": "invoices.create", "share": "invoices.create",
                      "credit_note": "invoices.return", "return_goods": "invoices.return"}
    export_name = "invoices"
    export_columns = [("number", "شماره"), ("get_document_type_display", "نوع"), ("issued_on", "تاریخ"), ("customer.business_name", "مشتری"),
                      ("order.number", "سفارش"), ("total", "مبلغ (ریال)")]

    def _respond(self, invoice, status=201):
        return Response(InvoiceDetailSerializer(self.get_queryset().get(pk=invoice.pk)).data, status=status)

    @extend_schema(request=IssueInvoiceSerializer, responses=InvoiceDetailSerializer)
    def create(self, request):
        data = IssueInvoiceSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return self._respond(services.issue_sales_invoice(data.validated_data["order"].pk, user=request.user, note=data.validated_data.get("note", "")))

    @extend_schema(request=CreditNoteSerializer, responses=InvoiceDetailSerializer)
    @action(detail=True, methods=["post"], url_path="credit-note")
    def credit_note(self, request, pk=None):
        invoice = self._sales()
        data = CreditNoteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return self._respond(services.issue_credit_note(invoice.pk, data.validated_data["amount"], user=request.user, note=data.validated_data["note"]))

    @extend_schema(request=ReturnSerializer, responses=InvoiceDetailSerializer)
    @action(detail=True, methods=["post"], url_path="return")
    def return_goods(self, request, pk=None):
        invoice = self._sales()
        data = ReturnSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return self._respond(services.issue_return(invoice.pk, user=request.user, **data.validated_data))

    def _sales(self):
        invoice = self.get_object()
        if invoice.document_type != Invoice.Type.SALES:
            raise serializers.ValidationError("این عملیات فقط روی فاکتور فروش ممکن است.")
        return invoice

    @extend_schema(request=ShareSerializer, responses=dict)
    @action(detail=True, methods=["post"])
    def share(self, request, pk=None):
        data = ShareSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        invoice, url = services.share(self.get_object().pk, user=request.user, **data.validated_data)
        return Response({"url": url, "expires_at": invoice.share_expires_at})


class PortalInvoiceViewSet(InvoiceBaseViewSet):
    queryset = BASE.prefetch_related("items", "corrections")
    permission_code = "portal.payments"
    http_method_names = ["get"]

    def get_queryset(self):
        customer = approved_customer(self.request.user)
        return super().get_queryset().filter(customer=customer) if customer else Invoice.objects.none()


class SharedInvoiceView(APIView):
    """Opened with the random link sent to the customer. Stops working when the link expires."""

    permission_classes = [AllowAny]

    def _get(self, token):
        invoice = BASE.prefetch_related("items", "corrections").filter(share_token=token, share_expires_at__gt=timezone.now()).first()
        if invoice is None:
            raise Http404
        return invoice

    @extend_schema(responses=InvoiceDetailSerializer)
    def get(self, request, token):
        invoice = self._get(token)
        data = InvoiceDetailSerializer(invoice).data
        data["customer_data"] = {k: v for k, v in data["customer_data"].items() if k not in ("national_id", "mobile", "address", "postal_code")}
        return Response(data)


class SharedInvoicePdfView(SharedInvoiceView):
    @extend_schema(responses=PDF)
    def get(self, request, token):
        invoice = self._get(token)
        return pdf_response(render_invoice(invoice), invoice.number)
