from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action

from apps.audit_logs.services import audit, snapshot

from .excel import xlsx_response
from .exceptions import BusinessError

EXPORT_LIMIT = 20000


def _resolve(obj, path):
    for part in path.split("."):
        if obj is None:
            return ""
        obj = getattr(obj, part)
        if callable(obj):
            obj = obj()
    return "" if obj is None else obj


class ExportMixin:
    """Adds GET <list>/export/ using the same filters as the list. Uses the list permission."""

    export_columns: list[tuple[str, str]] = []
    export_name = "export"

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=False, methods=["get"], url_path="export")
    def export(self, request):
        if not self.export_columns:
            raise BusinessError("خروجی اکسل برای این بخش تعریف نشده است.")
        queryset = self.filter_queryset(self.get_queryset())[:EXPORT_LIMIT]
        headers = [title for _, title in self.export_columns]
        rows = ([_resolve(obj, path) for path, _ in self.export_columns] for obj in queryset)
        return xlsx_response(headers, rows, self.export_name)


class StableOrderMixin:
    """Grouped (annotated) querysets lose Meta.ordering, which would make pages overlap."""

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        return queryset if queryset.ordered else queryset.order_by(*(queryset.model._meta.ordering or ["-pk"]))


class ReadViewSet(StableOrderMixin, ExportMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    pass


class AuditedModelViewSet(StableOrderMixin, ExportMixin, viewsets.ModelViewSet):
    """CRUD for master data. Every write is recorded with the old and new values."""

    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def perform_create(self, serializer):
        obj = serializer.save()
        audit("create", obj, new=snapshot(obj))

    def perform_update(self, serializer):
        old = snapshot(serializer.instance)
        obj = serializer.save()
        audit("update", obj, old=old, new=snapshot(obj))

    def perform_destroy(self, instance):
        from django.db.models import ProtectedError

        old, label, pk = snapshot(instance), instance._meta.label, instance.pk
        try:
            instance.delete()
        except ProtectedError:
            raise BusinessError("این مورد در بخش‌های دیگر استفاده شده و قابل حذف نیست؛ آن را غیرفعال کنید.") from None
        audit("delete", entity=label, entity_id=pk, old=old)
