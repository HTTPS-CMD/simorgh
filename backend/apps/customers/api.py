from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions, serializers
from rest_framework.decorators import action
from rest_framework.generics import ListAPIView
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.api import me_payload
from apps.accounts.models import User
from apps.accounts.services import start_session
from apps.common.text import ascii_digits, is_valid_mobile, is_valid_national_id, normalize_mobile
from apps.common.viewsets import ReadViewSet
from apps.permissions.services import has_permission
from apps.system_settings.api import FileUrlField

from . import services
from .models import (
    CustomerDocument,
    CustomerProfile,
    CustomerType,
    Province,
    RegistrationHistory,
    RegistrationRequest,
)
from .selectors import get_customer


class ProvinceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Province
        fields = ["id", "code", "name"]


class ProvinceListView(ListAPIView):
    queryset = Province.objects.all()
    serializer_class = ProvinceSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class ProfileFieldsMixin(serializers.Serializer):
    full_name = serializers.CharField(max_length=120)
    business_name = serializers.CharField(max_length=150)
    activity_type = serializers.CharField(max_length=120)
    national_id = serializers.CharField(max_length=20)
    province = serializers.PrimaryKeyRelatedField(queryset=Province.objects.all())
    city = serializers.CharField(max_length=80)
    address = serializers.CharField(max_length=500)
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def validate_national_id(self, value):
        value = ascii_digits(value).strip()
        if not is_valid_national_id(value):
            raise serializers.ValidationError("کد ملی یا شناسه ملی معتبر نیست.")
        return value

    def validate_postal_code(self, value):
        value = ascii_digits(value).replace("-", "").strip()
        if value and (len(value) != 10 or not value.isdigit()):
            raise serializers.ValidationError("کد پستی باید ۱۰ رقم باشد.")
        return value

    def validate_phone(self, value):
        return ascii_digits(value).strip()


class RegistrationCreateSerializer(ProfileFieldsMixin):
    mobile = serializers.CharField(max_length=20)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(trim_whitespace=False)
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True)

    def validate_mobile(self, value):
        value = normalize_mobile(value)
        if not is_valid_mobile(value):
            raise serializers.ValidationError("شماره موبایل معتبر نیست.")
        return value


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "registration"

    @extend_schema(request=RegistrationCreateSerializer, responses=dict)
    def post(self, request):
        data = RegistrationCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        customer = services.register_customer(**data.validated_data)
        start_session(request, customer.user)
        return Response({"user": me_payload(customer.user)}, status=201)


class CustomerDocumentSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)
    url = FileUrlField(source="file", read_only=True)
    name = serializers.CharField(source="file.original_name", read_only=True)
    mime_type = serializers.CharField(source="file.mime_type", read_only=True)

    class Meta:
        model = CustomerDocument
        fields = ["id", "kind", "kind_display", "url", "name", "mime_type", "created_at"]


class HistorySerializer(serializers.ModelSerializer):
    to_status_display = serializers.CharField(source="get_to_status_display")
    user_name = serializers.CharField(source="user.full_name", default=None)

    class Meta:
        model = RegistrationHistory
        fields = ["id", "from_status", "to_status", "to_status_display", "note", "user_name", "created_at"]


class MyRegistrationView(APIView):
    """A customer that is still waiting can see only this."""

    permission_classes = [IsAuthenticated]

    def _customer(self, request):
        customer = get_customer(request.user)
        if customer is None or not hasattr(customer, "registration"):
            raise exceptions.NotFound()
        return customer

    @extend_schema(responses=dict)
    def get(self, request):
        customer = self._customer(request)
        history = customer.registration.history.all()
        return Response({
            "code": customer.code, "business_name": customer.business_name, "status": customer.registration.status,
            "status_display": customer.registration.get_status_display(), "created_at": customer.registration.created_at,
            "documents": CustomerDocumentSerializer(customer.documents.select_related("file"), many=True).data,
            "history": [{"to_status": h.to_status, "label": h.get_to_status_display(), "note": h.note if h.to_status == "rejected" else "",
                         "created_at": h.created_at} for h in history],
        })


class DocumentUploadSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(CustomerDocument.Kind.choices)
    file = serializers.FileField()


class MyDocumentView(MyRegistrationView):
    parser_classes = [MultiPartParser]
    throttle_scope = "upload"
    http_method_names = ["post"]

    @extend_schema(request=DocumentUploadSerializer, responses=CustomerDocumentSerializer)
    def post(self, request):
        customer = self._customer(request)
        data = DocumentUploadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        document = services.add_document(customer, data.validated_data["kind"], data.validated_data["file"], request.user)
        return Response(CustomerDocumentSerializer(document).data, status=201)


class CustomerSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    mobile = serializers.CharField(source="user.mobile", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    province_name = serializers.CharField(source="province.name", read_only=True)
    customer_type_display = serializers.CharField(source="get_customer_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    sales_rep_name = serializers.CharField(source="sales_rep.full_name", default=None, read_only=True)

    class Meta:
        model = CustomerProfile
        fields = ["id", "code", "full_name", "mobile", "email", "business_name", "activity_type", "national_id", "province",
                  "province_name", "city", "address", "postal_code", "phone", "customer_type", "customer_type_display",
                  "status", "status_display", "notes", "sales_rep", "sales_rep_name", "created_at"]


class CustomerUpdateSerializer(ProfileFieldsMixin):
    customer_type = serializers.ChoiceField(CustomerType.choices, required=False)
    status = serializers.ChoiceField(["active", "suspended"], required=False)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    sales_rep = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(kind="staff"), allow_null=True, required=False)


class CustomerCreateSerializer(RegistrationCreateSerializer):
    pass


class CustomerViewSet(ReadViewSet):
    queryset = CustomerProfile.objects.select_related("user", "province", "sales_rep")
    serializer_class = CustomerSerializer
    permission_map = {"list": "customers.view", "create": "customers.create", "update": "customers.update",
                      "documents": ("registrations.review", "customers.update")}
    search_fields = ["business_name", "code", "user__full_name", "user__mobile", "national_id", "city"]
    filterset_fields = ["customer_type", "status", "province", "sales_rep"]
    ordering_fields = ["created_at", "business_name", "code"]
    export_name = "customers"
    export_columns = [("code", "کد"), ("business_name", "فروشگاه"), ("user.full_name", "نام"), ("user.mobile", "موبایل"),
                      ("get_customer_type_display", "نوع"), ("get_status_display", "وضعیت"), ("province.name", "استان"),
                      ("city", "شهر"), ("created_at", "تاریخ ثبت")]

    @extend_schema(request=CustomerCreateSerializer, responses=CustomerSerializer)
    def create(self, request):
        """Staff can add a customer; it still goes through the approval history."""
        data = CustomerCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with transaction.atomic():
            customer = services.register_customer(**data.validated_data)
            customer.user.must_change_password = True
            customer.user.save()
        return Response(self.get_serializer(customer).data, status=201)

    @extend_schema(request=CustomerUpdateSerializer, responses=CustomerSerializer)
    def partial_update(self, request, pk=None):
        customer = self.get_object()
        data = CustomerUpdateSerializer(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        fields = dict(data.validated_data)
        status, reason = fields.pop("status", None), fields.pop("reason", "")
        with transaction.atomic():
            if fields:
                customer = services.update_customer(customer, user=request.user, **fields)
            if status and status != customer.status:
                target = "approved" if status == "active" else "suspended"
                services.change_registration_status(customer.registration.pk, target, user=request.user, note=reason)
        return Response(self.get_serializer(self.get_queryset().get(pk=customer.pk)).data)

    @extend_schema(responses=CustomerDocumentSerializer(many=True), filters=False)
    @action(detail=True, methods=["get"])
    def documents(self, request, pk=None):
        documents = self.get_object().documents.select_related("file")
        return Response(CustomerDocumentSerializer(documents, many=True).data)


class RegistrationSerializer(serializers.ModelSerializer):
    customer = CustomerSerializer(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    documents = CustomerDocumentSerializer(source="customer.documents", many=True, read_only=True)
    history = HistorySerializer(many=True, read_only=True)

    class Meta:
        model = RegistrationRequest
        fields = ["id", "customer", "status", "status_display", "description",
                  "documents", "history", "created_at"]


class RegistrationStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(RegistrationRequest.Status.choices)
    customer_type = serializers.ChoiceField(CustomerType.choices, required=False)
    credit_limit = serializers.DecimalField(20, 0, min_value=0, required=False, allow_null=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class RegistrationViewSet(ReadViewSet):
    queryset = RegistrationRequest.objects.select_related("customer__user", "customer__province", "customer__sales_rep").prefetch_related(
        "customer__documents__file", "history__user")
    serializer_class = RegistrationSerializer
    permission_code = "registrations.review"
    search_fields = ["customer__business_name", "customer__user__full_name", "customer__user__mobile", "customer__code"]
    filterset_fields = ["status", "customer__customer_type", "customer__province"]
    ordering_fields = ["created_at"]

    @extend_schema(request=RegistrationStatusSerializer, responses=RegistrationSerializer)
    @action(detail=True, methods=["post"], url_path="status")
    def set_status(self, request, pk=None):
        obj = self.get_object()
        data = RegistrationStatusSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        if v.get("credit_limit") and not has_permission(request.user, "credits.manage"):
            raise exceptions.PermissionDenied("تعیین سقف اعتبار مجوز جدا دارد.")
        services.change_registration_status(obj.pk, v["status"], user=request.user, customer_type=v.get("customer_type", ""),
                                            note=v.get("note", ""), credit_limit=v.get("credit_limit"))
        return Response(self.get_serializer(self.get_queryset().get(pk=obj.pk)).data)
