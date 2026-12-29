from django.db.models import Count
from rest_framework import serializers

from apps.common.slugs import SlugOnCreateMixin
from apps.common.viewsets import AuditedModelViewSet
from apps.system_settings.api import FileUrlField

from .models import Category


class CategorySerializer(SlugOnCreateMixin, serializers.ModelSerializer):
    image = FileUrlField(required=False, allow_null=True)
    parent_name = serializers.CharField(source="parent.name", default=None, read_only=True)
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ["id", "parent", "parent_name", "name", "slug", "description", "image", "sort_order", "is_active", "product_count"]
        read_only_fields = ["slug"]

    def validate_parent(self, parent):
        if parent and parent.parent_id:
            raise serializers.ValidationError("دسته‌بندی حداکثر دو سطح دارد.")
        if parent and self.instance and (parent.pk == self.instance.pk or self.instance.children.exists()):
            raise serializers.ValidationError("این دسته نمی‌تواند زیرمجموعه شود.")
        return parent


class CategoryViewSet(AuditedModelViewSet):
    queryset = Category.objects.select_related("parent", "image").annotate(product_count=Count("products"))
    serializer_class = CategorySerializer
    permission_map = {"list": ("products.view", "catalog.manage"), "*": "catalog.manage"}
    search_fields = ["name"]
    filterset_fields = {"parent": ["exact", "isnull"], "is_active": ["exact"]}
    ordering_fields = ["name", "sort_order"]
    export_name = "categories"
    export_columns = [("name", "نام"), ("parent.name", "دسته اصلی"), ("is_active", "فعال")]

    def perform_update(self, serializer):
        from apps.products.services import refresh_search_text

        super().perform_update(serializer)
        refresh_search_text(category=serializer.instance)
