from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.accounting.models import BankAccount
from apps.common.viewsets import ReadViewSet
from apps.orders.api import PortalMixin
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file

from . import services
from .models import Check


class PortalCheckSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display")
    order_number = serializers.CharField(source="order.number", default=None)

    class Meta:
        model = Check
        fields = ["id", "number", "sayad_id", "amount", "bank", "branch", "issuer_name", "due_date", "status", "status_display", "order", "order_number", "created_at"]


class CheckSerializer(PortalCheckSerializer):
    customer_name = serializers.CharField(source="customer.business_name")
    image_url = serializers.CharField(source="image.url", default=None)
    bank_account_title = serializers.CharField(source="bank_account.title", default=None)
    allowed_transitions = serializers.SerializerMethodField()
    history = serializers.SerializerMethodField()

    class Meta(PortalCheckSerializer.Meta):
        fields = [*PortalCheckSerializer.Meta.fields, "customer", "customer_name", "image_url", "description", "bank_account", "bank_account_title",
                  "allowed_transitions", "history"]

    def get_allowed_transitions(self, obj) -> list:
        return [{"value": s.value, "label": s.label} for s in services.TRANSITIONS.get(obj.status, [])]

    def get_history(self, obj) -> list:
        return [{"id": h.pk, "to_status": h.to_status, "label": h.get_to_status_display(), "note": h.note, "user_name": h.user.full_name if h.user else None,
                 "created_at": h.created_at} for h in obj.history.all()]


class CheckCreateSerializer(serializers.ModelSerializer):
    image = serializers.FileField(required=False, allow_null=True)

    class Meta:
        model = Check
        fields = ["number", "sayad_id", "amount", "bank", "branch", "issuer_name", "due_date", "customer", "order", "image", "description"]
        extra_kwargs = {"amount": {"min_value": 1}}
        validators = []

    def validate_sayad_id(self, value):
        if value and (len(value) != 16 or not value.isdigit()):
            raise serializers.ValidationError("شناسه صیادی باید ۱۶ رقم باشد.")
        return value


class CheckStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(Check.Status.choices)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)
    bank_account = serializers.PrimaryKeyRelatedField(queryset=BankAccount.objects.filter(is_active=True), required=False, allow_null=True)


FILTERS = {"status": ["exact", "in"], "due_date": ["gte", "lte"], "order": ["exact"]}


class CheckViewSet(ReadViewSet):
    queryset = Check.objects.select_related("customer", "order", "image", "bank_account").prefetch_related("history__user")
    serializer_class = CheckSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    permission_map = {"list": "checks.view", "*": "checks.manage"}
    search_fields = ["number", "sayad_id", "bank", "issuer_name", "customer__business_name"]
    filterset_fields = FILTERS | {"customer": ["exact"]}
    ordering_fields = ["due_date", "amount", "created_at"]
    export_name = "checks"
    export_columns = [("number", "شماره چک"), ("bank", "بانک"), ("customer.business_name", "مشتری"), ("issuer_name", "صادرکننده"), ("amount", "مبلغ (ریال)"),
                      ("due_date", "سررسید"), ("get_status_display", "وضعیت")]

    @extend_schema(request=CheckCreateSerializer, responses=CheckSerializer)
    def create(self, request):
        data = CheckCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        if v.get("image"):
            v["image"] = store_file(v["image"], FileAttachment.Kind.CHECK, owner=v["customer"].user, user=request.user)
        return Response(self.get_serializer(services.register_check(user=request.user, **v)).data, status=201)

    @extend_schema(request=CheckStatusSerializer, responses=CheckSerializer)
    @action(detail=True, methods=["post"], url_path="status")
    def set_status(self, request, pk=None):
        data = CheckStatusSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        services.change_status(self.get_object().pk, v["status"], user=request.user, note=v.get("note", ""), bank_account=v.get("bank_account"))
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data)


class PortalCheckViewSet(PortalMixin, ReadViewSet):
    permission_code = "portal.finance"
    serializer_class = PortalCheckSerializer
    queryset = Check.objects.none()
    filterset_fields = FILTERS
    search_fields = ["number", "bank"]
    ordering_fields = ["due_date", "amount"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset
        return Check.objects.filter(customer=self.customer).select_related("order")
