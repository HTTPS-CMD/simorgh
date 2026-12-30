from django.db.models import Count
from rest_framework import serializers

from apps.common.slugs import SlugOnCreateMixin, unique_slug
from apps.common.viewsets import AuditedModelViewSet
from apps.system_settings.api import FileUrlField

from .models import VehicleManufacturer, VehicleModel


class ManufacturerSerializer(SlugOnCreateMixin, serializers.ModelSerializer):
    logo = FileUrlField(required=False, allow_null=True)
    model_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = VehicleManufacturer
        fields = ["id", "name", "slug", "logo", "sort_order", "is_active", "model_count"]
        read_only_fields = ["slug"]


class VehicleModelSerializer(serializers.ModelSerializer):
    image = FileUrlField(required=False, allow_null=True)
    manufacturer_name = serializers.CharField(source="manufacturer.name", read_only=True)
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = VehicleModel
        fields = ["id", "manufacturer", "manufacturer_name", "brand", "name", "slug", "image", "year_from", "year_to",
                  "description", "keywords", "sort_order", "is_active", "product_count"]
        read_only_fields = ["slug"]

    def validate(self, data):
        start = data.get("year_from", getattr(self.instance, "year_from", None))
        end = data.get("year_to", getattr(self.instance, "year_to", None))
        if start and end and end < start:
            raise serializers.ValidationError({"year_to": "سال پایان باید بعد از سال شروع باشد."})
        return data

    def create(self, data):
        data["slug"] = unique_slug(VehicleModel, f"{data['manufacturer'].name} {data['name']}")
        return super().create(data)


class _VehicleViewSet(AuditedModelViewSet):
    permission_map = {"list": ("products.view", "catalog.manage"), "*": "catalog.manage"}

    def perform_update(self, serializer):
        from apps.products.services import refresh_search_text

        super().perform_update(serializer)
        obj = serializer.instance
        key = "vehicles" if isinstance(obj, VehicleModel) else "vehicles__manufacturer"
        refresh_search_text(**{key: obj})


class ManufacturerViewSet(_VehicleViewSet):
    queryset = VehicleManufacturer.objects.select_related("logo").annotate(model_count=Count("models"))
    serializer_class = ManufacturerSerializer
    search_fields = ["name"]
    filterset_fields = ["is_active"]
    ordering_fields = ["name", "sort_order"]
    export_name = "manufacturers"
    export_columns = [("name", "نام"), ("is_active", "فعال")]


class VehicleModelViewSet(_VehicleViewSet):
    queryset = VehicleModel.objects.select_related("manufacturer", "image").annotate(product_count=Count("products", distinct=True))
    serializer_class = VehicleModelSerializer
    search_fields = ["name", "brand", "manufacturer__name"]
    filterset_fields = ["manufacturer", "is_active"]
    ordering_fields = ["name", "sort_order"]
    export_name = "vehicles"
    export_columns = [("manufacturer.name", "سازنده"), ("name", "مدل"), ("year_from", "از سال"), ("year_to", "تا سال")]
