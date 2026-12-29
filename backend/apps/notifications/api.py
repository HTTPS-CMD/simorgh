from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.viewsets import AuditedModelViewSet, ReadViewSet

from .events import EVENTS
from .models import Notification, NotificationTemplate, SmsMessage
from .services import retry, unknown_variables


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "body", "link", "read_at", "created_at"]


class MyNotificationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    queryset = Notification.objects.none()

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user) if self.request.user.is_authenticated else self.queryset

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data["unread"] = self.get_queryset().filter(read_at=None).count()
        return response

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        self.get_queryset().filter(pk=pk, read_at=None).update(read_at=timezone.now())
        return Response(status=204)

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self.get_queryset().filter(read_at=None).update(read_at=timezone.now())
        return Response(status=204)


class TemplateSerializer(serializers.ModelSerializer):
    event_label = serializers.SerializerMethodField()
    variables = serializers.SerializerMethodField()

    class Meta:
        model = NotificationTemplate
        fields = ["id", "event", "event_label", "title", "body", "sms_enabled", "in_app_enabled", "variables"]
        read_only_fields = ["event"]

    def get_event_label(self, obj) -> str:
        return EVENTS[obj.event][0] if obj.event in EVENTS else obj.event

    def get_variables(self, obj) -> list[str]:
        return EVENTS[obj.event][2] if obj.event in EVENTS else []

    def validate_body(self, value):
        if wrong := unknown_variables(self.instance.event, value):
            raise serializers.ValidationError("متغیر ناشناخته در متن: " + "، ".join(sorted(wrong)))
        return value


class TemplateViewSet(AuditedModelViewSet):
    queryset = NotificationTemplate.objects.all()
    serializer_class = TemplateSerializer
    permission_code = "notifications.manage"
    http_method_names = ["get", "patch"]
    search_fields = ["title", "body", "event"]


class SmsSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display")
    user_name = serializers.CharField(source="user.full_name", default=None)
    text = serializers.SerializerMethodField()

    class Meta:
        model = SmsMessage
        fields = ["id", "mobile", "user_name", "event", "text", "status", "status_display", "provider", "provider_message_id", "attempts",
                  "error", "sent_at", "created_at"]

    def get_text(self, obj) -> str:
        return "(کد یک‌بارمصرف)" if obj.is_sensitive else obj.text


class SmsViewSet(ReadViewSet):
    queryset = SmsMessage.objects.select_related("user")
    serializer_class = SmsSerializer
    permission_code = "notifications.manage"
    search_fields = ["mobile", "user__full_name", "event"]
    filterset_fields = ["status", "event"]
    ordering_fields = ["created_at"]
    export_name = "sms"
    export_columns = [("created_at", "زمان"), ("mobile", "موبایل"), ("event", "رویداد"), ("get_status_display", "وضعیت"), ("error", "خطا")]

    @extend_schema(request=None, responses={202: None})
    @action(detail=True, methods=["post"])
    def retry(self, request, pk=None):
        retry(self.get_object())
        return Response(status=202)
