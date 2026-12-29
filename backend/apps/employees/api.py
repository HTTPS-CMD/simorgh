from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.text import is_valid_mobile, normalize_mobile
from apps.common.viewsets import AuditedModelViewSet, ReadViewSet
from apps.permissions.catalog import STAFF_CODES
from apps.permissions.models import Role

from . import services
from .models import Department, Employee


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "code", "name"]


class DepartmentViewSet(AuditedModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_map = {"list": ("employees.manage", "reports.employees"), "*": "employees.manage"}


class EmployeeSerializer(serializers.ModelSerializer):
    mobile = serializers.CharField(source="user.mobile", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    last_login = serializers.DateTimeField(source="user.last_login", read_only=True)
    department_name = serializers.CharField(source="department.name", default=None, read_only=True)
    role = serializers.SerializerMethodField()
    role_name = serializers.SerializerMethodField()
    extra_permissions = serializers.SerializerMethodField()

    class Meta:
        model = Employee
        fields = ["id", "user", "mobile", "full_name", "email", "is_active", "last_login", "department", "department_name",
                  "personnel_code", "job_title", "role", "role_name", "extra_permissions", "created_at"]

    def _role(self, obj):
        links = list(obj.user.user_roles.all())
        return links[0].role if links else None

    def get_role(self, obj) -> int | None:
        role = self._role(obj)
        return role.pk if role else None

    def get_role_name(self, obj) -> str | None:
        role = self._role(obj)
        return role.name if role else None

    def get_extra_permissions(self, obj) -> list[str]:
        return [p.permission.code for p in obj.user.direct_permissions.all()]


class EmployeeWriteSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=120)
    email = serializers.EmailField(required=False, allow_blank=True)
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(), allow_null=True, required=False)
    personnel_code = serializers.CharField(max_length=30, allow_blank=True, allow_null=True, required=False)
    job_title = serializers.CharField(max_length=80, allow_blank=True, required=False)
    role = serializers.PrimaryKeyRelatedField(queryset=Role.objects.filter(kind="staff"))
    extra_permissions = serializers.ListField(child=serializers.ChoiceField(sorted(STAFF_CODES)), required=False)

    def validate_personnel_code(self, value):
        value = value or None
        clash = Employee.objects.filter(personnel_code=value) if value else Employee.objects.none()
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("این کد پرسنلی تکراری است.")
        return value


class EmployeeCreateSerializer(EmployeeWriteSerializer):
    mobile = serializers.CharField(max_length=20)
    password = serializers.CharField(trim_whitespace=False)

    def validate_mobile(self, value):
        value = normalize_mobile(value)
        if not is_valid_mobile(value):
            raise serializers.ValidationError("شماره موبایل معتبر نیست.")
        return value


class EmployeeUpdateSerializer(EmployeeWriteSerializer):
    is_active = serializers.BooleanField(required=False)


class PasswordSerializer(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False)


class EmployeeViewSet(ReadViewSet, mixins.CreateModelMixin, viewsets.GenericViewSet):
    queryset = Employee.objects.select_related("user", "department").prefetch_related(
        "user__user_roles__role", "user__direct_permissions__permission")
    serializer_class = EmployeeSerializer
    permission_code = "employees.manage"
    search_fields = ["user__full_name", "user__mobile", "personnel_code", "job_title"]
    filterset_fields = {"department": ["exact"], "user__is_active": ["exact"], "user__user_roles__role": ["exact"]}
    ordering_fields = ["created_at", "user__full_name"]
    export_name = "employees"
    export_columns = [("user.full_name", "نام"), ("user.mobile", "موبایل"), ("department.name", "واحد"),
                      ("job_title", "سمت"), ("user.is_active", "فعال")]

    @extend_schema(request=EmployeeCreateSerializer, responses=EmployeeSerializer)
    def create(self, request, *args, **kwargs):
        data = EmployeeCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        employee = services.create_employee(actor=request.user, **data.validated_data)
        return Response(self.get_serializer(self.get_queryset().get(pk=employee.pk)).data, status=201)

    @extend_schema(request=EmployeeUpdateSerializer, responses=EmployeeSerializer)
    def partial_update(self, request, *args, **kwargs):
        employee = self.get_object()
        data = EmployeeUpdateSerializer(employee, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        services.update_employee(employee, actor=request.user, **data.validated_data)
        return Response(self.get_serializer(self.get_queryset().get(pk=employee.pk)).data)

    @extend_schema(request=PasswordSerializer, responses={204: None})
    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        data = PasswordSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.reset_employee_password(self.get_object(), data.validated_data["password"], request.user)
        return Response(status=204)
