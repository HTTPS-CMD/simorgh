from rest_framework import serializers

from apps.common.viewsets import ReadViewSet

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "user", "user_name", "action", "module", "entity", "entity_id", "summary", "old_value",
                  "new_value", "ip_address", "created_at"]


class AuditLogViewSet(ReadViewSet):
    queryset = AuditLog.objects.select_related("user")
    serializer_class = AuditLogSerializer
    permission_code = "audit.view"
    search_fields = ["action", "entity", "entity_id", "summary", "user__full_name", "user__mobile"]
    filterset_fields = {"module": ["exact"], "action": ["exact"], "user": ["exact"], "created_at": ["date__gte", "date__lte"]}
    ordering_fields = ["created_at"]
    export_name = "audit-log"
    export_columns = [("created_at", "زمان"), ("user.full_name", "کاربر"), ("action", "عملیات"), ("entity", "موجودیت"),
                      ("entity_id", "شناسه"), ("summary", "شرح"), ("ip_address", "آی‌پی")]
