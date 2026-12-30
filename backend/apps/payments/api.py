from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounting.models import BankAccount, ChartOfAccount
from apps.checkout.models import PaymentMethod
from apps.common.openapi import ROWS
from apps.common.viewsets import ReadViewSet
from apps.customers.models import CustomerProfile
from apps.orders.api import PortalMixin, idempotency_key
from apps.orders.models import Order
from apps.permissions.services import has_permission
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file

from . import services
from .models import BankTransaction, Payment


class PaymentSerializer(serializers.ModelSerializer):
    direction_display = serializers.CharField(source="get_direction_display")
    method_display = serializers.CharField(source="get_method_display")
    status_display = serializers.CharField(source="get_status_display")
    customer_name = serializers.CharField(source="customer.business_name", default=None)
    order_number = serializers.CharField(source="order.number", default=None)
    bank_account_title = serializers.CharField(source="bank_account.title", default=None)
    counter_account_name = serializers.CharField(source="counter_account.name", default=None)
    receipt_url = serializers.CharField(source="receipt.url", default=None)
    receipt_document = serializers.SerializerMethodField()
    unallocated = serializers.SerializerMethodField()
    reviewed_by_name = serializers.CharField(source="reviewed_by.full_name", default=None)

    class Meta:
        model = Payment
        fields = ["id", "number", "direction", "direction_display", "customer", "customer_name", "order", "order_number", "method", "method_display",
                  "amount", "status", "status_display", "bank_account", "bank_account_title", "counter_account_name", "counterparty",
                  "counterparty_account", "tracking_number", "paid_on", "receipt_url", "receipt_document", "description", "review_note",
                  "reviewed_by_name", "reviewed_at", "unallocated", "created_at"]

    def get_receipt_document(self, obj) -> int | None:
        document = getattr(obj, "receipt_document", None)
        return document.pk if document else None

    def get_unallocated(self, obj) -> str:
        if obj.status != Payment.Status.APPROVED or obj.direction == "out" or not obj.customer_id:
            return "0"
        return str(obj.amount - sum(a.amount for a in obj.allocations.all() if a.is_active))


class PortalPaymentSerializer(PaymentSerializer):
    class Meta(PaymentSerializer.Meta):
        fields = [f for f in PaymentSerializer.Meta.fields if f not in ("counter_account_name", "reviewed_by_name", "customer", "customer_name")]


class PaymentCreateSerializer(serializers.Serializer):
    method = serializers.ChoiceField(["cash", "card", "bank"])
    amount = serializers.DecimalField(20, 0, min_value=1)
    paid_on = serializers.DateField(default=timezone.localdate)
    order = serializers.PrimaryKeyRelatedField(queryset=Order.objects.all(), required=False, allow_null=True)
    bank_account = serializers.PrimaryKeyRelatedField(queryset=BankAccount.objects.filter(is_active=True), required=False, allow_null=True)
    tracking_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    counterparty = serializers.CharField(max_length=120, required=False, allow_blank=True)
    counterparty_account = serializers.CharField(max_length=40, required=False, allow_blank=True)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True)
    receipt = serializers.FileField(required=False, allow_null=True)


class StaffPaymentCreateSerializer(PaymentCreateSerializer):
    direction = serializers.ChoiceField(Payment.Direction.choices, default="in")
    customer = serializers.PrimaryKeyRelatedField(queryset=CustomerProfile.objects.all(), required=False, allow_null=True)
    counter_account = serializers.PrimaryKeyRelatedField(queryset=ChartOfAccount.objects.filter(is_active=True).exclude(code__in=["1101", "1102", "1103", "1104"]),
                                                         required=False, allow_null=True)


class NoteSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class AllocateSerializer(serializers.Serializer):
    order = serializers.PrimaryKeyRelatedField(queryset=Order.objects.all())
    amount = serializers.DecimalField(20, 0, min_value=1)


def _note(request):
    data = NoteSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    return data.validated_data.get("note", "")


class PaymentBaseViewSet(ReadViewSet):
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    search_fields = ["number", "tracking_number", "customer__business_name", "order__number", "counterparty"]
    filterset_fields = {"status": ["exact"], "method": ["exact"], "direction": ["exact"], "customer": ["exact"], "order": ["exact"], "paid_on": ["gte", "lte"]}
    ordering_fields = ["paid_on", "amount", "created_at"]
    export_name = "payments"
    export_columns = [("number", "شماره"), ("paid_on", "تاریخ"), ("customer.business_name", "مشتری"), ("get_direction_display", "نوع"), ("get_method_display", "روش"),
                      ("amount", "مبلغ (ریال)"), ("tracking_number", "پیگیری"), ("get_status_display", "وضعیت")]
    base = Payment.objects.select_related("customer", "order", "bank_account", "counter_account", "receipt", "reviewed_by", "receipt_document").prefetch_related("allocations")


class PaymentViewSet(PaymentBaseViewSet):
    queryset = PaymentBaseViewSet.base
    serializer_class = PaymentSerializer
    permission_map = {"list": "payments.view", "create": "payments.create", "approve": "payments.approve", "reject": "payments.approve",
                      "reverse": "payments.approve", "allocate": "payments.approve"}

    def _respond(self, payment, status=200):
        return Response(self.get_serializer(self.get_queryset().get(pk=payment.pk)).data, status=status)

    @extend_schema(request=StaffPaymentCreateSerializer, responses=PaymentSerializer)
    def create(self, request):
        data = StaffPaymentCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        customer = v.get("customer")
        if v.get("receipt"):
            v["receipt"] = store_file(v["receipt"], FileAttachment.Kind.RECEIPT, owner=customer.user if customer else None, user=request.user)
        return self._respond(services.create_payment(user=request.user, idempotency_key=idempotency_key(request), **v), 201)

    @extend_schema(request=NoteSerializer, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._respond(services.approve_payment(self.get_object().pk, user=request.user, note=_note(request)))

    @extend_schema(request=NoteSerializer, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._respond(services.reject_payment(self.get_object().pk, user=request.user, note=_note(request)))

    @extend_schema(request=NoteSerializer, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        return self._respond(services.reverse_payment(self.get_object().pk, user=request.user, note=_note(request)))

    @extend_schema(request=AllocateSerializer, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def allocate(self, request, pk=None):
        data = AllocateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return self._respond(services.allocate(self.get_object().pk, data.validated_data["order"].pk, data.validated_data["amount"], user=request.user))


class PortalPaymentViewSet(PortalMixin, PaymentBaseViewSet):
    permission_code = "portal.payments"
    serializer_class = PortalPaymentSerializer
    queryset = Payment.objects.none()
    http_method_names = ["get", "post"]

    def get_throttles(self):
        self.throttle_scope = "receipt" if self.action == "create" else None
        return super().get_throttles()

    def get_queryset(self):
        return self.queryset if getattr(self, "swagger_fake_view", False) else self.base.filter(customer=self.customer)

    @extend_schema(request=PaymentCreateSerializer, responses=PortalPaymentSerializer)
    def create(self, request):
        data = PaymentCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        if v["method"] == "cash":
            raise serializers.ValidationError({"method": ["پرداخت نقدی توسط واحد مالی ثبت می‌شود."]})
        if v["method"] == "card" and v.get("order"):
            raise serializers.ValidationError({"method": ["کارت به کارت را از صفحهٔ پرداخت همان سفارش انجام دهید."]})
        if v["method"] == "card" and not PaymentMethod.objects.filter(code="card_to_card", is_enabled=True).exists():
            raise serializers.ValidationError({"method": ["کارت به کارت در حال حاضر فعال نیست."]})
        if v.get("order") and v["order"].customer_id != self.customer.pk:
            raise serializers.ValidationError({"order": ["سفارش پیدا نشد."]})
        if v.get("bank_account") and not v["bank_account"].show_to_customers:
            raise serializers.ValidationError({"bank_account": ["حساب مقصد معتبر نیست."]})
        if v.get("receipt"):
            v["receipt"] = store_file(v["receipt"], FileAttachment.Kind.RECEIPT, owner=request.user, user=request.user)
        payment = services.create_payment(user=request.user, customer=self.customer, idempotency_key=idempotency_key(request), **v)
        return Response(self.get_serializer(self.get_queryset().get(pk=payment.pk)).data, status=201)


class DepositAccountsView(PortalMixin, APIView):
    """Company accounts the customer may pay into. Balances are never included."""

    permission_code = "portal.payments"

    @extend_schema(responses={200: ROWS})
    def get(self, request):
        rows = BankAccount.objects.filter(is_active=True, show_to_customers=True)
        return Response([{"id": b.pk, "title": b.title, "bank_name": b.bank_name, "holder_name": b.holder_name, "account_number": b.account_number,
                          "iban": b.iban, "card_number": b.card_number} for b in rows])


class BankTransactionSerializer(serializers.ModelSerializer):
    transaction_type_display = serializers.CharField(source="get_transaction_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    bank_account_title = serializers.CharField(source="bank_account.title", read_only=True)
    customer_name = serializers.CharField(source="customer.business_name", default=None, read_only=True)
    order_number = serializers.CharField(source="order.number", default=None, read_only=True)
    counter_account_name = serializers.CharField(source="counter_account.name", default=None, read_only=True)
    payment_number = serializers.CharField(source="payment.number", default=None, read_only=True)
    receipt_url = serializers.CharField(source="receipt.url", default=None, read_only=True)

    class Meta:
        model = BankTransaction
        fields = ["id", "number", "transaction_type", "transaction_type_display", "amount", "transaction_date", "bank_account", "bank_account_title",
                  "counterparty", "counterparty_account", "tracking_number", "description", "receipt_url", "customer", "customer_name", "order",
                  "order_number", "counter_account", "counter_account_name", "payment_number", "status", "status_display", "review_note", "created_at"]


class BankTransactionCreateSerializer(serializers.ModelSerializer):
    receipt = serializers.FileField(required=False, allow_null=True)

    class Meta:
        model = BankTransaction
        fields = ["transaction_type", "amount", "transaction_date", "bank_account", "counterparty", "counterparty_account", "tracking_number",
                  "description", "customer", "order", "counter_account", "receipt"]
        extra_kwargs = {"amount": {"min_value": 1}, "customer": {"required": False}, "order": {"required": False}, "counter_account": {"required": False}}
        validators = []


class BankTransactionViewSet(ReadViewSet):
    queryset = BankTransaction.objects.select_related("bank_account", "customer", "order", "counter_account", "payment", "receipt")
    serializer_class = BankTransactionSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    permission_map = {"list": "bank.view", "*": "bank.manage"}
    search_fields = ["number", "tracking_number", "counterparty", "customer__business_name"]
    filterset_fields = {"status": ["exact"], "transaction_type": ["exact"], "bank_account": ["exact"], "customer": ["exact"], "transaction_date": ["gte", "lte"]}
    ordering_fields = ["transaction_date", "amount", "created_at"]
    export_name = "bank-transactions"
    export_columns = [("number", "شماره"), ("transaction_date", "تاریخ"), ("bank_account.title", "حساب"), ("get_transaction_type_display", "نوع"),
                      ("amount", "مبلغ (ریال)"), ("tracking_number", "پیگیری"), ("counterparty", "طرف حساب"), ("get_status_display", "وضعیت")]

    @extend_schema(request=BankTransactionCreateSerializer, responses=BankTransactionSerializer)
    def create(self, request):
        data = BankTransactionCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        if v.get("receipt"):
            v["receipt"] = store_file(v["receipt"], FileAttachment.Kind.RECEIPT, user=request.user)
        return Response(self.get_serializer(services.create_bank_transaction(user=request.user, **v)).data, status=201)

    def _review(self, request, approve):
        if approve and not has_permission(request.user, "payments.approve"):
            self.permission_denied(request, message="تأیید تراکنش به مجوز تأیید پرداخت نیاز دارد.")
        item = services.review_bank_transaction(self.get_object().pk, user=request.user, approve=approve, note=_note(request))
        return Response(self.get_serializer(self.get_queryset().get(pk=item.pk)).data)

    @extend_schema(request=NoteSerializer, responses=BankTransactionSerializer)
    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        return self._review(request, True)

    @extend_schema(request=NoteSerializer, responses=BankTransactionSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._review(request, False)
