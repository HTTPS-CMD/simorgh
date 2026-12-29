import uuid

from django.db.models import DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce
from drf_spectacular.utils import extend_schema, extend_schema_serializer
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.exceptions import BusinessError
from apps.common.viewsets import AuditedModelViewSet, ReadViewSet
from apps.customers.models import CustomerProfile

from .models import AccountingPeriod, BankAccount, ChartOfAccount, JournalEntry, JournalEntryLine
from .services import bank_balances, set_period_closed

ZERO = Value(0, DecimalField(max_digits=20, decimal_places=0))


@extend_schema_serializer(component_name="ChartAccount")
class AccountSerializer(serializers.ModelSerializer):
    account_type_display = serializers.CharField(source="get_account_type_display", read_only=True)
    debit = serializers.DecimalField(20, 0, read_only=True, default=0)
    credit = serializers.DecimalField(20, 0, read_only=True, default=0)

    class Meta:
        model = ChartOfAccount
        fields = ["id", "code", "name", "account_type", "account_type_display", "is_system", "is_active", "debit", "credit"]
        read_only_fields = ["is_system"]

    def validate(self, data):
        if self.instance and self.instance.is_system and {k for k, v in data.items() if getattr(self.instance, k) != v} - {"name"}:
            raise serializers.ValidationError("در حساب‌های سیستمی فقط نام قابل تغییر است.")
        return data


class ChartOfAccountViewSet(AuditedModelViewSet):
    """Also works as the trial balance: every account carries its posted debit and credit totals."""

    serializer_class = AccountSerializer
    permission_map = {"list": ("accounting.view", "payments.create", "bank.view"), "*": "accounting.post"}
    search_fields = ["code", "name"]
    filterset_fields = ["account_type", "is_active"]
    ordering_fields = ["code"]
    export_name = "trial-balance"
    export_columns = [("code", "کد"), ("name", "حساب"), ("get_account_type_display", "نوع"), ("debit", "بدهکار"), ("credit", "بستانکار")]

    def get_queryset(self):
        posted = Q(lines__entry__status="posted")
        return ChartOfAccount.objects.annotate(debit=Coalesce(Sum("lines__debit", filter=posted), ZERO), credit=Coalesce(Sum("lines__credit", filter=posted), ZERO))

    def perform_destroy(self, instance):
        if instance.is_system:
            raise BusinessError("حساب سیستمی قابل حذف نیست.")
        super().perform_destroy(ChartOfAccount.objects.get(pk=instance.pk))


class LineSerializer(serializers.ModelSerializer):
    account_code = serializers.CharField(source="account.code")
    account_name = serializers.CharField(source="account.name")
    customer_name = serializers.CharField(source="customer.business_name", default=None)
    bank_account_title = serializers.CharField(source="bank_account.title", default=None)

    class Meta:
        model = JournalEntryLine
        fields = ["id", "account", "account_code", "account_name", "customer_name", "bank_account_title", "debit", "credit", "description"]


class JournalSerializer(serializers.ModelSerializer):
    lines = LineSerializer(many=True, read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", default=None, read_only=True)
    period_name = serializers.CharField(source="period.name", read_only=True)
    reversed_by_number = serializers.SerializerMethodField()
    reversal_of_number = serializers.CharField(source="reversal_of.number", default=None, read_only=True)

    class Meta:
        model = JournalEntry
        fields = ["id", "number", "date", "entry_type", "description", "reference", "status", "status_display", "total", "period_name",
                  "created_by_name", "reversal_of_number", "reversed_by_number", "lines", "created_at"]

    def get_reversed_by_number(self, obj) -> str | None:
        reversed_by = getattr(obj, "reversed_by", None)
        return reversed_by.number if reversed_by else None


class ManualLineSerializer(serializers.Serializer):
    account = serializers.SlugRelatedField(slug_field="code", queryset=ChartOfAccount.objects.filter(is_active=True))
    debit = serializers.DecimalField(20, 0, min_value=0, default=0)
    credit = serializers.DecimalField(20, 0, min_value=0, default=0)
    customer = serializers.PrimaryKeyRelatedField(queryset=CustomerProfile.objects.all(), required=False, allow_null=True)
    bank_account = serializers.PrimaryKeyRelatedField(queryset=BankAccount.objects.all(), required=False, allow_null=True)
    description = serializers.CharField(max_length=200, required=False, allow_blank=True)


class ManualEntrySerializer(serializers.Serializer):
    date = serializers.DateField()
    description = serializers.CharField(max_length=300)
    reference = serializers.CharField(max_length=60, required=False, allow_blank=True)
    lines = ManualLineSerializer(many=True, min_length=2)


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)


class JournalViewSet(ReadViewSet):
    queryset = JournalEntry.objects.select_related("created_by", "period", "reversal_of", "reversed_by").prefetch_related(
        "lines__account", "lines__customer", "lines__bank_account")
    serializer_class = JournalSerializer
    permission_map = {"list": "accounting.view", "create": "accounting.post", "reverse": "accounting.post"}
    search_fields = ["number", "description", "reference"]
    filterset_fields = {"entry_type": ["exact"], "date": ["gte", "lte"], "period": ["exact"]}
    ordering_fields = ["date", "number", "total"]
    export_name = "journal"
    export_columns = [("number", "سند"), ("date", "تاریخ"), ("description", "شرح"), ("reference", "مرجع"), ("total", "مبلغ"), ("created_by.full_name", "ثبت‌کننده")]

    @extend_schema(request=ManualEntrySerializer, responses=JournalSerializer)
    def create(self, request):
        from apps.finance.services import post_customer_entry

        data = ManualEntrySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        key = request.headers.get("Idempotency-Key", "")[:80] or uuid.uuid4().hex
        lines = [(x["account"].code, x["debit"], x["credit"], x.get("customer"), x.get("bank_account"), x.get("description", "")) for x in v["lines"]]
        entry = post_customer_entry("manual", v["description"], lines, source_key=f"manual:{key}", reference=v.get("reference", ""), user=request.user, date=v["date"])
        if entry is None:
            raise BusinessError("سند بدون مبلغ ثبت نمی‌شود.")
        return Response(self.get_serializer(self.get_queryset().get(pk=entry.pk)).data, status=201)

    @extend_schema(request=ReasonSerializer, responses=JournalSerializer)
    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        from apps.finance.services import reverse_manual_entry

        data = ReasonSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        entry = reverse_manual_entry(self.get_object().pk, user=request.user, reason=data.validated_data["reason"])
        return Response(self.get_serializer(self.get_queryset().get(pk=entry.pk)).data, status=201)


class LedgerLineSerializer(LineSerializer):
    entry_number = serializers.CharField(source="entry.number")
    date = serializers.DateField(source="entry.date")
    entry_description = serializers.CharField(source="entry.description")
    reference = serializers.CharField(source="entry.reference")

    class Meta(LineSerializer.Meta):
        fields = [*LineSerializer.Meta.fields, "entry", "entry_number", "date", "entry_description", "reference"]


class LedgerViewSet(ReadViewSet):
    queryset = JournalEntryLine.objects.filter(entry__status="posted").select_related("entry", "account", "customer", "bank_account").order_by("-id")
    serializer_class = LedgerLineSerializer
    permission_code = "accounting.view"
    filterset_fields = {"account": ["exact"], "customer": ["exact"], "bank_account": ["exact"], "entry__date": ["gte", "lte"]}
    search_fields = ["entry__number", "entry__description", "entry__reference"]
    export_name = "ledger"
    export_columns = [("entry.date", "تاریخ"), ("entry.number", "سند"), ("account.code", "حساب"), ("account.name", "نام حساب"), ("entry.description", "شرح"),
                      ("debit", "بدهکار"), ("credit", "بستانکار")]


class PeriodSerializer(serializers.ModelSerializer):
    closed_by_name = serializers.CharField(source="closed_by.full_name", default=None, read_only=True)

    class Meta:
        model = AccountingPeriod
        fields = ["id", "name", "start_date", "end_date", "is_closed", "closed_by_name", "closed_at"]
        read_only_fields = ["is_closed", "closed_at"]

    def validate(self, data):
        if AccountingPeriod.objects.filter(start_date__lte=data["end_date"], end_date__gte=data["start_date"]).exists():
            raise serializers.ValidationError("این بازه با دورهٔ دیگری هم‌پوشانی دارد.")
        return data


class PeriodViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    queryset = AccountingPeriod.objects.select_related("closed_by")
    serializer_class = PeriodSerializer
    permission_map = {"list": "accounting.view", "*": "accounting.close"}

    @extend_schema(request=None, responses=PeriodSerializer)
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        return Response(self.get_serializer(set_period_closed(self.get_object().pk, True, request.user)).data)

    @extend_schema(request=None, responses=PeriodSerializer)
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        return Response(self.get_serializer(set_period_closed(self.get_object().pk, False, request.user)).data)


class BankAccountSerializer(serializers.ModelSerializer):
    balance = serializers.SerializerMethodField()

    class Meta:
        model = BankAccount
        fields = ["id", "title", "bank_name", "holder_name", "account_number", "iban", "card_number", "show_to_customers", "is_active", "balance"]

    def get_balance(self, obj) -> str:
        if "bank_balances" not in self.context:
            self.context["bank_balances"] = bank_balances()
        return str(self.context["bank_balances"].get(obj.pk, 0))

    def validate_iban(self, value):
        value = value.replace(" ", "").upper()
        if value and (len(value) != 26 or not value.startswith("IR") or not value[2:].isdigit()):
            raise serializers.ValidationError("شبا باید با IR شروع شود و ۲۴ رقم داشته باشد.")
        return value

    def validate_card_number(self, value):
        value = value.replace("-", "").replace(" ", "")
        if value and (len(value) != 16 or not value.isdigit()):
            raise serializers.ValidationError("شماره کارت باید ۱۶ رقم باشد.")
        return value


class BankAccountViewSet(AuditedModelViewSet):
    queryset = BankAccount.objects.all()
    serializer_class = BankAccountSerializer
    permission_map = {"list": "bank.view", "*": "bank.manage"}
    search_fields = ["title", "bank_name"]
    filterset_fields = ["is_active"]
    export_name = "bank-accounts"
    export_columns = [("title", "عنوان"), ("bank_name", "بانک"), ("account_number", "شماره حساب"), ("iban", "شبا")]


