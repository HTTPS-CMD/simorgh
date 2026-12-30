from rest_framework import serializers

from apps.common.slugs import SlugOnCreateMixin
from apps.common.viewsets import AuditedModelViewSet
from apps.system_settings.api import FileUrlField

from .models import Brand


class BrandSerializer(SlugOnCreateMixin, serializers.ModelSerializer):
    logo = FileUrlField(required=False, allow_null=True)
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Brand
        fields = ["id", "name", "slug", "country", "description", "logo", "sort_order", "is_active", "in_price_menu", "price_list_at",
                  "import_label", "product_count"]
        read_only_fields = ["slug", "price_list_at"]


class BrandViewSet(AuditedModelViewSet):
    serializer_class = BrandSerializer
    permission_map = {"list": ("products.view", "catalog.manage"), "*": "catalog.manage"}
    search_fields = ["name", "country"]
    filterset_fields = ["is_active", "in_price_menu"]
    ordering_fields = ["name", "sort_order", "product_count", "price_list_at"]
    export_name = "brands"
    export_columns = [("name", "نام"), ("country", "کشور"), ("is_active", "فعال")]

    def get_queryset(self):
        from django.db.models import Count

        return Brand.objects.select_related("logo").annotate(product_count=Count("products"))

    def perform_update(self, serializer):
        from apps.products.services import refresh_search_text

        super().perform_update(serializer)
        refresh_search_text(brand=serializer.instance)
