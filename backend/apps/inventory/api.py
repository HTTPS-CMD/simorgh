from django.db import transaction
from django.db.models import F
from django.db.models.functions import Greatest
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.viewsets import AuditedModelViewSet, ReadViewSet
from apps.products.models import Product

from . import services
from .models import Inventory, StockMovement, StockReservation, Warehouse


class WarehouseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Warehouse
        fields = ["id", "code", "name", "address", "is_default", "is_active"]

    def validate(self, data):
        default = data.get("is_default", getattr(self.instance, "is_default", False))
        if default and not data.get("is_active", getattr(self.instance, "is_active", True)):
            raise serializers.ValidationError("انبار پیش‌فرض باید فعال باشد.")
        return data

    @transaction.atomic
    def save(self, **kwargs):
        if self.validated_data.get("is_default"):
            Warehouse.objects.filter(is_default=True).update(is_default=False)
        return super().save(**kwargs)


class WarehouseViewSet(AuditedModelViewSet):
    queryset = Warehouse.objects.all()
    serializer_class = WarehouseSerializer
    permission_map = {"list": "inventory.view", "*": "inventory.settings"}
    search_fields = ["name", "code"]


class InventorySerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    brand_name = serializers.CharField(source="product.brand.name", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    available = serializers.IntegerField(read_only=True)
    is_low = serializers.SerializerMethodField()

    class Meta:
        model = Inventory
        fields = ["id", "product", "product_name", "sku", "brand_name", "warehouse", "warehouse_name", "physical", "reserved",
                  "safety_stock", "low_stock_threshold", "available", "is_low", "updated_at"]
        read_only_fields = ["product", "warehouse", "physical", "reserved"]

    def get_is_low(self, obj) -> bool:
        return obj.available <= obj.low_stock_threshold


class InventoryViewSet(ReadViewSet):
    serializer_class = InventorySerializer
    permission_map = {"list": "inventory.view", "update": "inventory.settings"}
    search_fields = ["product__search_text"]
    filterset_fields = ["warehouse", "product", "product__brand", "product__category"]
    ordering_fields = ["physical", "reserved", "available_db", "product__name", "updated_at"]
    export_name = "inventory"
    export_columns = [("product.sku", "کد"), ("product.name", "کالا"), ("warehouse.name", "انبار"), ("physical", "فیزیکی"),
                      ("reserved", "رزرو"), ("safety_stock", "ذخیره احتیاطی"), ("available", "قابل فروش")]

    def get_queryset(self):
        qs = Inventory.objects.select_related("product__brand", "warehouse").annotate(
            available_db=Greatest(F("physical") - F("reserved") - F("safety_stock"), 0))
        state = self.request.query_params.get("state")
        if state == "out":
            qs = qs.filter(available_db=0)
        elif state == "low":
            qs = qs.filter(available_db__gt=0, available_db__lte=F("low_stock_threshold"))
        elif state == "reserved":
            qs = qs.filter(reserved__gt=0)
        return qs

    @extend_schema(request=InventorySerializer, responses=InventorySerializer)
    def partial_update(self, request, pk=None):
        inv = self.get_object()
        data = self.get_serializer(inv, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        services.update_limits(inv, safety_stock=data.validated_data.get("safety_stock", inv.safety_stock),
                               low_stock_threshold=data.validated_data.get("low_stock_threshold", inv.low_stock_threshold))
        return Response(self.get_serializer(self.get_queryset().get(pk=inv.pk)).data)


class MovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    movement_type_display = serializers.CharField(source="get_movement_type_display", read_only=True)
    employee_name = serializers.CharField(source="employee.full_name", default=None, read_only=True)

    class Meta:
        model = StockMovement
        fields = ["id", "product", "product_name", "sku", "warehouse", "warehouse_name", "movement_type", "movement_type_display",
                  "quantity", "physical_after", "reserved_after", "reference", "order", "employee_name", "description", "created_at"]


class MovementViewSet(ReadViewSet):
    queryset = StockMovement.objects.select_related("product", "warehouse", "employee")
    serializer_class = MovementSerializer
    permission_code = "inventory.view"
    search_fields = ["product__search_text", "reference", "description"]
    filterset_fields = {"movement_type": ["exact", "in"], "warehouse": ["exact"], "product": ["exact"], "created_at": ["date__gte", "date__lte"]}
    ordering_fields = ["created_at", "quantity"]
    export_name = "stock-movements"
    export_columns = [("created_at", "زمان"), ("product.sku", "کد"), ("product.name", "کالا"), ("warehouse.name", "انبار"),
                      ("get_movement_type_display", "نوع"), ("quantity", "تعداد"), ("physical_after", "موجودی پس از عملیات"),
                      ("reference", "مرجع"), ("employee.full_name", "کاربر"), ("description", "شرح")]


class ReservationSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.number")
    customer_name = serializers.CharField(source="order.customer.business_name")
    product_name = serializers.CharField(source="product.name")
    sku = serializers.CharField(source="product.sku")
    warehouse_name = serializers.CharField(source="warehouse.name")
    status_display = serializers.CharField(source="get_status_display")

    class Meta:
        model = StockReservation
        fields = ["id", "order", "order_number", "customer_name", "product", "product_name", "sku", "warehouse_name", "quantity",
                  "status", "status_display", "created_at"]


class ReservationViewSet(ReadViewSet):
    queryset = StockReservation.objects.select_related("order__customer", "product", "warehouse")
    serializer_class = ReservationSerializer
    permission_code = "inventory.view"
    search_fields = ["order__number", "product__search_text", "order__customer__business_name"]
    filterset_fields = ["status", "warehouse", "product"]
    ordering_fields = ["created_at", "quantity"]
    export_name = "reservations"
    export_columns = [("order.number", "سفارش"), ("product.sku", "کد"), ("product.name", "کالا"), ("quantity", "تعداد"), ("get_status_display", "وضعیت")]


class StockOperationSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.filter(is_active=True))
    quantity = serializers.IntegerField(min_value=0, max_value=100_000_000)
    unit_cost = serializers.DecimalField(20, 0, min_value=0, required=False, allow_null=True)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True)


class _StockOperationView(APIView):
    def data(self, request):
        serializer = StockOperationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def run(self, request, v):
        raise NotImplementedError

    @extend_schema(request=StockOperationSerializer, responses={201: MovementSerializer})
    def post(self, request):
        return Response(MovementSerializer(self.run(request, self.data(request))).data, status=201)


class ReceiveView(_StockOperationView):
    permission_code = "inventory.receive"

    def run(self, request, v):
        return services.receive(v["product"], v["warehouse"], v["quantity"], user=request.user, unit_cost=v.get("unit_cost"),
                                description=v.get("description", ""))


class IssueView(_StockOperationView):
    permission_code = "inventory.issue"

    def run(self, request, v):
        return services.issue(v["product"], v["warehouse"], v["quantity"], user=request.user, description=v.get("description", ""))


class AdjustView(_StockOperationView):
    """quantity is the counted physical quantity, not the difference."""

    permission_code = "inventory.adjust"

    def run(self, request, v):
        return services.adjust(v["product"], v["warehouse"], v["quantity"], user=request.user, reason=v.get("description", ""))
