from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import BusinessError
from apps.common.viewsets import AuditedModelViewSet, ReadViewSet

from . import services
from .adapters import available_adapters
from .models import Discrepancy, IntegrationConfig, IntegrationJob, IntegrationMapping, SyncHistory
from .tasks import run_inventory_sync


class ConfigSerializer(serializers.ModelSerializer):
    secret = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)
    has_secret = serializers.SerializerMethodField()

    class Meta:
        model = IntegrationConfig
        fields = ["is_enabled", "adapter", "endpoint", "username", "secret", "has_secret", "software_version", "timeout_seconds", "sync_interval_minutes",
                  "max_retries", "stock_strategy", "apply_inventory", "last_health_at", "last_health_ok", "last_health_message", "last_sync_at"]
        read_only_fields = ["last_health_at", "last_health_ok", "last_health_message", "last_sync_at"]
        extra_kwargs = {"sync_interval_minutes": {"min_value": 5, "max_value": 1440}, "timeout_seconds": {"min_value": 1, "max_value": 120},
                        "max_retries": {"min_value": 1, "max_value": 20}}

    def get_has_secret(self, obj) -> bool:
        return bool(obj.encrypted_secret)


class IntegrationStatusView(APIView):
    permission_map = {"get": "integration.view", "patch": "integration.manage"}

    def _payload(self):
        config = services.get_config()
        jobs = IntegrationJob.objects
        adapters = [{"code": a.code, "label": a.label, "is_real": a.is_real} for a in available_adapters()]
        return Response({
            "config": ConfigSerializer(config).data, "adapters": adapters,
            "has_real_adapter": any(a["is_real"] and a["code"] == config.adapter for a in adapters),
            "strategies": [{"value": v, "label": t} for v, t in IntegrationConfig.StockStrategy.choices],
            "counts": {s: jobs.filter(status=s).count() for s in IntegrationJob.Status.values} | {
                "backlog": services.backlog().count(), "discrepancies": Discrepancy.objects.filter(is_open=True).count()},
        })

    @extend_schema(responses=dict)
    def get(self, request):
        return self._payload()

    @extend_schema(request=ConfigSerializer, responses=dict)
    def patch(self, request):
        data = ConfigSerializer(services.get_config(), data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        values = dict(data.validated_data)
        services.update_config(user=request.user, secret=values.pop("secret", None), **values)
        return self._payload()


class IntegrationHealthView(APIView):
    permission_code = "integration.manage"

    @extend_schema(request=None, responses=dict)
    def post(self, request):
        ok, message = services.check_health()
        return Response({"ok": ok, "message": message})


class InventorySyncView(APIView):
    permission_code = "integration.manage"

    @extend_schema(request=None, responses={202: dict})
    def post(self, request):
        if not services.get_config().is_enabled:
            raise BusinessError("اتصال پارسیان غیرفعال است.", "integration_disabled")
        run_inventory_sync.delay(request.user.pk)
        return Response({"message": "همگام‌سازی در صف اجرا قرار گرفت."}, status=202)


class BacklogView(APIView):
    permission_code = "integration.manage"

    @extend_schema(request=None, responses=dict)
    def post(self, request):
        return Response({"queued": services.enqueue_backlog(request.user)})


class JobSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display")
    status_display = serializers.CharField(source="get_status_display")
    order_number = serializers.CharField(source="order.number")
    customer_name = serializers.CharField(source="order.customer.business_name")
    external_id = serializers.SerializerMethodField()
    logs = serializers.SerializerMethodField()

    class Meta:
        model = IntegrationJob
        fields = ["id", "kind", "kind_display", "order", "order_number", "customer_name", "idempotency_key", "status", "status_display", "retry_count",
                  "next_run_at", "finished_at", "last_error", "external_id", "logs", "created_at"]

    def get_external_id(self, obj) -> str | None:
        return next((d.external_id for d in obj.order.external_documents.all() if d.idempotency_key == obj.idempotency_key), None)

    def get_logs(self, obj) -> list:
        return [{"id": x.pk, "success": x.success, "message": x.message, "duration_ms": x.duration_ms, "created_at": x.created_at} for x in obj.logs.all()]


class JobViewSet(ReadViewSet):
    queryset = IntegrationJob.objects.select_related("order__customer").prefetch_related("order__external_documents", "logs")
    serializer_class = JobSerializer
    permission_map = {"list": "integration.view", "retry": "integration.manage"}
    search_fields = ["order__number", "idempotency_key", "last_error"]
    filterset_fields = ["status", "kind"]
    ordering_fields = ["created_at", "retry_count"]
    export_name = "integration-jobs"
    export_columns = [("order.number", "سفارش"), ("get_kind_display", "عملیات"), ("get_status_display", "وضعیت"), ("retry_count", "تلاش"), ("last_error", "خطا")]

    @extend_schema(request=None, responses=JobSerializer)
    @action(detail=True, methods=["post"])
    def retry(self, request, pk=None):
        services.retry_job(self.get_object().pk, request.user)
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data)


class MappingSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)

    class Meta:
        model = IntegrationMapping
        fields = ["id", "external_code", "external_name", "product", "product_name", "product_sku", "created_at"]


class MappingViewSet(AuditedModelViewSet):
    queryset = IntegrationMapping.objects.select_related("product")
    serializer_class = MappingSerializer
    permission_map = {"list": "integration.view", "*": "integration.manage"}
    search_fields = ["external_code", "external_name", "product__search_text"]
    export_name = "integration-mappings"
    export_columns = [("external_code", "کد پارسیان"), ("product.sku", "کد محصول"), ("product.name", "محصول")]


class DiscrepancySerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display")
    product_name = serializers.CharField(source="product.name", default=None)
    product_sku = serializers.CharField(source="product.sku", default=None)

    class Meta:
        model = Discrepancy
        fields = ["id", "kind", "kind_display", "external_code", "external_name", "product", "product_name", "product_sku", "local_quantity",
                  "remote_quantity", "note", "is_open", "created_at"]


class DiscrepancyViewSet(ReadViewSet):
    queryset = Discrepancy.objects.select_related("product")
    serializer_class = DiscrepancySerializer
    permission_code = "integration.view"
    search_fields = ["external_code", "external_name", "product__search_text"]
    filterset_fields = ["kind", "is_open"]
    export_name = "discrepancies"
    export_columns = [("get_kind_display", "نوع"), ("external_code", "کد پارسیان"), ("external_name", "نام در پارسیان"), ("product.sku", "کد محصول"),
                      ("local_quantity", "موجودی سایت"), ("remote_quantity", "موجودی پارسیان")]


class SyncHistorySerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", default=None)

    class Meta:
        model = SyncHistory
        fields = ["id", "trigger", "success", "received", "matched", "updated", "discrepancies", "error", "user_name", "started_at", "finished_at"]


class SyncHistoryViewSet(ReadViewSet):
    queryset = SyncHistory.objects.select_related("user")
    serializer_class = SyncHistorySerializer
    permission_code = "integration.view"
    filterset_fields = ["success", "trigger"]
