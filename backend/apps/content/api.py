import re

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit_logs.services import audit
from apps.common.viewsets import AuditedModelViewSet
from apps.system_settings.api import FileUrlField
from apps.system_settings.services import get_setting

from .models import Banner, Notice

LINK = re.compile(r"(/(?!/)|https://|tel:|mailto:)\S*", re.I)


class ScheduledSerializer(serializers.ModelSerializer):
    def validate_link(self, value):
        value = value.strip()
        if value and not LINK.fullmatch(value):
            raise serializers.ValidationError("نشانی باید با / یا https:// شروع شود.")
        return value

    def validate(self, data):
        start, end = (data.get(k, getattr(self.instance, k, None)) for k in ("starts_at", "ends_at"))
        if start and end and end <= start:
            raise serializers.ValidationError({"ends_at": "پایان باید بعد از شروع باشد."})
        return data


class BannerSerializer(ScheduledSerializer):
    image = FileUrlField(required=False, allow_null=True)
    mobile_image = FileUrlField(required=False, allow_null=True)
    position_display = serializers.CharField(source="get_position_display", read_only=True)

    class Meta:
        model = Banner
        fields = ["id", "position", "position_display", "title", "highlight", "subtitle", "button_label", "link", "image", "mobile_image", "image_only",
                  "theme", "art", "starts_at", "ends_at", "sort_order", "is_active"]

    def validate(self, data):
        data = super().validate(data)
        if data.get("image_only", getattr(self.instance, "image_only", False)) and not data.get("image", getattr(self.instance, "image", None)):
            raise serializers.ValidationError({"image": "برای بنر آماده، تصویر لازم است."})
        return data


class NoticeSerializer(ScheduledSerializer):
    class Meta:
        model = Notice
        fields = ["id", "text", "link", "starts_at", "ends_at", "sort_order", "is_active"]


class BannerViewSet(AuditedModelViewSet):
    queryset = Banner.objects.select_related("image", "mobile_image")
    serializer_class = BannerSerializer
    permission_code = "content.manage"
    search_fields = ["title", "subtitle"]
    filterset_fields = ["position", "is_active"]
    ordering_fields = ["sort_order", "title"]


class NoticeViewSet(AuditedModelViewSet):
    queryset = Notice.objects.all()
    serializer_class = NoticeSerializer
    permission_code = "content.manage"
    search_fields = ["text"]
    filterset_fields = ["is_active"]
    ordering_fields = ["sort_order"]


class PublicHomeView(APIView):
    """Everything on the home page that administrators arrange."""

    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        public = ("id", "title", "highlight", "subtitle", "button_label", "link", "image", "mobile_image", "image_only", "theme", "art")
        rows = {"hero": [], "promo": []}
        for banner in Banner.objects.live().select_related("image", "mobile_image"):
            data = BannerSerializer(banner).data
            rows[banner.position].append({k: data[k] for k in public})
        notices = [{"id": n.pk, "text": n.text, "link": n.link} for n in Notice.objects.live()]
        return Response(rows | {"notices": notices, "slide_seconds": get_setting("home.slide_seconds"), "notice_seconds": get_setting("home.notice_seconds")})


class ClearCacheView(APIView):
    """Checks the permission and records who did it. The site's page cache lives in the web server, which calls this first.

    The Redis store is left alone on purpose: it holds no site data, only sign-in limits and job locks.
    """

    permission_code = ("settings.manage", "content.manage", "seo.manage", "theme.manage", "catalog.manage", "products.create", "products.update")

    @extend_schema(request=dict, responses=dict)
    def post(self, request):
        if not request.data.get("auto"):  # after every save in the catalogue the site is refreshed quietly
            audit("cache.clear", summary="پاک کردن کش سایت")
        return Response({"message": "کش سایت پاک شد."})
