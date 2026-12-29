import uuid

from django.db import transaction
from django.db.models import Count
from rest_framework import serializers, viewsets
from rest_framework.mixins import ListModelMixin

from apps.audit_logs.services import audit, snapshot
from apps.common.exceptions import BusinessError
from apps.common.viewsets import AuditedModelViewSet

from .models import Permission, Role
from .services import set_role_permissions


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["code", "name", "module", "module_name"]


class RoleSerializer(serializers.ModelSerializer):
    permissions = serializers.ListField(child=serializers.CharField(), write_only=True, required=False)
    permission_codes = serializers.SerializerMethodField()
    user_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Role
        fields = ["id", "code", "name", "description", "kind", "is_system", "permissions", "permission_codes", "user_count"]
        read_only_fields = ["code", "is_system"]

    def get_permission_codes(self, obj) -> list[str]:
        return [p.code for p in obj.permissions.all()]

    def validate_kind(self, value):
        if self.instance and self.instance.kind != value:
            raise serializers.ValidationError("نوع نقش پس از ایجاد قابل تغییر نیست.")
        return value

    @transaction.atomic
    def create(self, data):
        codes = data.pop("permissions", [])
        role = Role.objects.create(code=f"role-{uuid.uuid4().hex[:8]}", **data)
        set_role_permissions(role, codes)
        return role

    @transaction.atomic
    def update(self, instance, data):
        codes = data.pop("permissions", None)
        role = super().update(instance, data)
        if codes is not None:
            set_role_permissions(role, codes)
            role = Role.objects.prefetch_related("permissions").get(pk=role.pk)
        return role


class RoleViewSet(AuditedModelViewSet):
    queryset = Role.objects.prefetch_related("permissions").annotate(user_count=Count("user_roles", distinct=True))
    serializer_class = RoleSerializer
    permission_map = {"list": ("roles.manage", "employees.manage"), "*": "roles.manage"}
    search_fields = ["name"]
    filterset_fields = ["kind"]

    def perform_destroy(self, instance):
        if instance.is_system:
            raise BusinessError("نقش‌های پایه قابل حذف نیستند.")
        if instance.user_roles.exists():
            raise BusinessError("این نقش به کاربرانی اختصاص دارد؛ ابتدا نقش آن‌ها را تغییر دهید.")
        old = snapshot(instance)
        audit("delete", instance, old=old)
        instance.delete()


class PermissionViewSet(ListModelMixin, viewsets.GenericViewSet):
    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer
    permission_code = ("roles.manage", "employees.manage")
    pagination_class = None
