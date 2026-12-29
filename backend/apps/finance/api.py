from django.db.models import Sum
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.viewsets import ReadViewSet
from apps.orders.api import PortalMixin

from . import services
from .models import CreditLimit, CreditRequest, CustomerAccount, FinancialTransaction


def summary_payload(customer):
    return {k: str(v) for k, v in services.credit_summary(customer).items() if k != "exposure"}


class AccountSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.business_name", read_only=True)
    customer_code = serializers.CharField(source="customer.code", read_only=True)
    customer_type = serializers.CharField(source="customer.customer_type", read_only=True)
    customer_type_display = serializers.CharField(source="customer.get_customer_type_display", read_only=True)
    mobile = serializers.CharField(source="customer.user.mobile", read_only=True)

    class Meta:
        model = CustomerAccount
        fields = ["id", "customer", "customer_name", "customer_code", "customer_type", "customer_type_display", "mobile", "opening_balance",
                  "total_debit", "total_credit", "balance", "credit_limit", "updated_at"]


class TransactionSerializer(serializers.ModelSerializer):
    journal_number = serializers.CharField(source="journal_entry.number")
    date = serializers.DateField(source="journal_entry.date")

    class Meta:
        model = FinancialTransaction
        fields = ["id", "date", "kind", "description", "reference", "debit", "credit", "balance_after", "journal_number", "created_at"]


class CreditLimitHistorySerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name")

    class Meta:
        model = CreditLimit
        fields = ["id", "old_limit", "new_limit", "reason", "user_name", "created_at"]


class LimitSerializer(serializers.Serializer):
    credit_limit = serializers.DecimalField(20, 0, min_value=0)
    reason = serializers.CharField(max_length=300)


class OpeningSerializer(serializers.Serializer):
    amount = serializers.DecimalField(20, 0)


class AccountDetailSerializer(AccountSerializer):
    """Documentation of the detail response, which adds the live credit figures."""

    credit = serializers.DictField(read_only=True)
    limit_history = CreditLimitHistorySerializer(many=True, read_only=True)

    class Meta(AccountSerializer.Meta):
        fields = [*AccountSerializer.Meta.fields, "credit", "limit_history"]


class AccountViewSet(ReadViewSet):
    queryset = CustomerAccount.objects.select_related("customer__user")
    serializer_class = AccountSerializer
    permission_map = {"list": ("finance.view", "credits.view"), "transactions": "finance.view", "set_limit": "credits.manage", "opening": "accounting.post"}
    search_fields = ["customer__business_name", "customer__code", "customer__user__mobile", "customer__user__full_name"]
    filterset_fields = {"customer": ["exact"], "customer__customer_type": ["exact"], "balance": ["gt", "lt"], "credit_limit": ["gt"]}
    ordering_fields = ["balance", "credit_limit", "total_debit", "customer__business_name"]
    export_name = "customer-accounts"
    export_columns = [("customer.code", "کد"), ("customer.business_name", "مشتری"), ("total_debit", "بدهکار"), ("total_credit", "بستانکار"),
                      ("balance", "مانده"), ("credit_limit", "سقف اعتبار")]

    @extend_schema(responses=AccountDetailSerializer)
    def retrieve(self, request, *args, **kwargs):
        account = self.get_object()
        return Response(self.get_serializer(account).data | {
            "credit": summary_payload(account.customer),
            "limit_history": CreditLimitHistorySerializer(account.limit_history.select_related("user")[:30], many=True).data})

    @extend_schema(responses=TransactionSerializer(many=True))
    @action(detail=True, methods=["get"])
    def transactions(self, request, pk=None):
        page = self.paginate_queryset(self.get_object().transactions.select_related("journal_entry"))
        return self.get_paginated_response(TransactionSerializer(page, many=True).data)

    @extend_schema(request=LimitSerializer, responses=AccountSerializer)
    @action(detail=True, methods=["post"], url_path="credit-limit")
    def set_limit(self, request, pk=None):
        data = LimitSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.change_credit_limit(self.get_object().customer, data.validated_data["credit_limit"], user=request.user, reason=data.validated_data["reason"])
        return self.retrieve(request, pk=pk)

    @extend_schema(request=OpeningSerializer, responses=AccountSerializer)
    @action(detail=True, methods=["post"], url_path="opening-balance")
    def opening(self, request, pk=None):
        data = OpeningSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.set_opening_balance(self.get_object().customer, data.validated_data["amount"], user=request.user)
        return self.retrieve(request, pk=pk)


class CreditRequestSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.business_name", read_only=True)
    current_limit = serializers.DecimalField(20, 0, source="customer.account.credit_limit", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    reviewer_name = serializers.CharField(source="reviewer.full_name", default=None, read_only=True)

    class Meta:
        model = CreditRequest
        fields = ["id", "customer", "customer_name", "current_limit", "requested_limit", "approved_limit", "reason", "status", "status_display",
                  "response", "reviewer_name", "reviewed_at", "created_at"]
        read_only_fields = ["customer", "approved_limit", "status", "response", "reviewed_at"]
        extra_kwargs = {"requested_limit": {"min_value": 1}}


class CreditReviewSerializer(serializers.Serializer):
    approve = serializers.BooleanField()
    approved_limit = serializers.DecimalField(20, 0, min_value=1, required=False, allow_null=True)
    response = serializers.CharField(max_length=500, required=False, allow_blank=True)


class CreditRequestViewSet(ReadViewSet):
    queryset = CreditRequest.objects.select_related("customer__account", "reviewer")
    serializer_class = CreditRequestSerializer
    permission_map = {"list": "credits.view", "review": "credits.manage"}
    search_fields = ["customer__business_name", "customer__code"]
    filterset_fields = ["status", "customer"]
    ordering_fields = ["created_at", "requested_limit"]

    @extend_schema(request=CreditReviewSerializer, responses=CreditRequestSerializer)
    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        data = CreditReviewSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.review_credit_request(self.get_object().pk, user=request.user, **data.validated_data)
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data)


# ----------------------------------------------------------------- portal
class PortalFinanceView(PortalMixin, APIView):
    permission_code = "portal.finance"

    @extend_schema(responses=dict)
    def get(self, request):
        payments = self.customer.payments.filter(status="approved", direction="in").aggregate(s=Sum("amount"))["s"] or 0
        return Response(summary_payload(self.customer) | {"approved_payments": str(payments)})


class PortalTransactionViewSet(PortalMixin, ReadViewSet):
    permission_code = "portal.finance"
    serializer_class = TransactionSerializer
    queryset = FinancialTransaction.objects.none()
    filterset_fields = {"created_at": ["date__gte", "date__lte"]}
    search_fields = ["description", "reference"]
    export_name = "statement"
    export_columns = [("journal_entry.date", "تاریخ"), ("description", "شرح"), ("reference", "مرجع"), ("debit", "بدهکار"), ("credit", "بستانکار"), ("balance_after", "مانده")]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset
        return FinancialTransaction.objects.filter(account__customer=self.customer).select_related("journal_entry")


class PortalCreditRequestViewSet(PortalMixin, mixins.CreateModelMixin, ReadViewSet):
    permission_code = "portal.finance"
    serializer_class = CreditRequestSerializer
    queryset = CreditRequest.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset
        return CreditRequest.objects.filter(customer=self.customer).select_related("customer__account", "reviewer")

    def perform_create(self, serializer):
        v = serializer.validated_data
        serializer.instance = services.request_credit(self.customer, v["requested_limit"], v["reason"])
