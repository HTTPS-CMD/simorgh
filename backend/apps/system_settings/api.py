from django.conf import settings as dj_settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.http import content_disposition_header
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import exceptions, mixins, serializers
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.text import is_valid_mobile, normalize_mobile
from apps.common.viewsets import ReadViewSet
from apps.permissions.services import user_codes

from .models import ContactMessage, FileAttachment
from .registry import GROUPS, HOME_GROUPS, SEO_GROUPS, SETTINGS, THEME_GROUPS
from .services import all_settings, store_file, theme, update_settings

STAFF_FILE_PERMISSION = {
    FileAttachment.Kind.CUSTOMER_DOCUMENT: {"registrations.review", "customers.update"},
    FileAttachment.Kind.RECEIPT: {"payments.view"},
    FileAttachment.Kind.CHECK: {"checks.view"},
}


@extend_schema_field(OpenApiTypes.STR)
class FileUrlField(serializers.Field):
    """Read: URL of the file. Write: id of an uploaded file (or null)."""

    def __init__(self, kind=FileAttachment.Kind.PUBLIC_IMAGE, **kwargs):
        self.kind = kind
        super().__init__(**kwargs)

    def to_representation(self, value):
        return f"/api/files/{value.pk}/"

    def to_internal_value(self, data):
        if data in ("", None):
            return None
        text = str(data).strip("/").split("/")[-1]
        try:
            return FileAttachment.objects.get(pk=text, kind=self.kind)
        except (FileAttachment.DoesNotExist, DjangoValidationError) as exc:
            raise serializers.ValidationError("فایل پیدا نشد.") from exc


class FileView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = []

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    def get(self, request, pk):
        item = get_object_or_404(FileAttachment, pk=pk)
        public = item.kind == FileAttachment.Kind.PUBLIC_IMAGE
        if not public:
            user = request.user
            if not user.is_authenticated:
                raise exceptions.NotAuthenticated()
            if item.owner_id != user.pk and not user_codes(user) & STAFF_FILE_PERMISSION[item.kind]:
                raise exceptions.NotFound()
        if dj_settings.USE_X_ACCEL_REDIRECT:
            response = HttpResponse(content_type=item.mime_type)
            response["X-Accel-Redirect"] = f"/protected-media/{item.file.name}"
        else:
            response = FileResponse(item.file.open("rb"), content_type=item.mime_type)
        response["Content-Disposition"] = content_disposition_header(False, item.original_name)
        response["Cache-Control"] = "public, max-age=31536000, immutable" if public else "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
        return response


class PublicImageUploadView(APIView):
    """Images for products, brands, campaigns and the logo."""

    parser_classes = [MultiPartParser]
    permission_code = ("products.create", "products.update", "catalog.manage", "campaigns.manage", "settings.manage",
                       "content.manage", "seo.manage")
    throttle_scope = "upload"

    @extend_schema(request={"multipart/form-data": {"type": "object", "properties": {"file": {"type": "string", "format": "binary"}}}}, responses=dict)
    def post(self, request):
        if "file" not in request.FILES:
            raise serializers.ValidationError({"file": ["فایلی انتخاب نشده است."]})
        item = store_file(request.FILES["file"], FileAttachment.Kind.PUBLIC_IMAGE, user=request.user)
        return Response({"id": str(item.id), "url": item.url, "name": item.original_name}, status=201)


class SettingsView(APIView):
    permission_code = "settings.manage"
    groups = GROUPS

    def _payload(self):
        values = all_settings()
        return {"groups": [
            {"key": g, "label": label, "items": [
                {"key": k, "label": s[1], "type": s[2], "value": values[k]} for k, s in SETTINGS.items() if s[0] == g
            ]} for g, label in self.groups.items()
        ]}

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(self._payload())

    @extend_schema(request=dict, responses=dict)
    def patch(self, request):
        if not isinstance(request.data, dict):
            raise serializers.ValidationError("ساختار داده معتبر نیست.")
        update_settings(dict(request.data), self.groups)
        return Response(self._payload())


class HomeSettingsView(SettingsView):
    permission_code = "content.manage"
    groups = HOME_GROUPS


class SeoSettingsView(SettingsView):
    permission_code = "seo.manage"
    groups = SEO_GROUPS


class ThemeSettingsView(SettingsView):
    permission_code = "theme.manage"
    groups = THEME_GROUPS


class PublicThemeView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(theme())


class PublicSettingsView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        data = all_settings(public_only=True)
        if data["company.logo"]:
            data["company.logo"] = f"/api/files/{data['company.logo']}/"
        return Response(data)


class ContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ["id", "name", "mobile", "subject", "message", "is_handled", "created_at"]
        read_only_fields = ["is_handled"]

    def validate_mobile(self, value):
        value = normalize_mobile(value)
        if not is_valid_mobile(value):
            raise serializers.ValidationError("شماره موبایل معتبر نیست.")
        return value


class ContactCreateView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "contact"

    @extend_schema(request=ContactMessageSerializer, responses={201: None})
    def post(self, request):
        data = ContactMessageSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        data.save()
        return Response({"message": "پیام شما ثبت شد."}, status=201)


class ContactHandleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ["is_handled"]


class ContactMessageViewSet(mixins.UpdateModelMixin, ReadViewSet):
    queryset = ContactMessage.objects.all()
    permission_code = "contact.view"
    http_method_names = ["get", "patch"]
    search_fields = ["name", "mobile", "subject"]
    filterset_fields = ["is_handled"]

    def get_serializer_class(self):
        return ContactHandleSerializer if self.action == "partial_update" else ContactMessageSerializer
