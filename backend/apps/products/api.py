from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Exists, F, OuterRef, ProtectedError, Q
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, serializers
from rest_framework.decorators import action
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit_logs.services import audit, snapshot
from apps.brands.models import Brand
from apps.categories.models import Category
from apps.common.excel import xlsx_response
from apps.common.exceptions import BusinessError
from apps.common.viewsets import ReadViewSet
from apps.customers.selectors import approved_customer
from apps.permissions.services import has_permission
from apps.pricing.models import PriceTier
from apps.pricing.services import catalog_prices, set_prices
from apps.system_settings.api import FileUrlField
from apps.vehicles.models import VehicleManufacturer, VehicleModel

from . import importing, services
from .models import ImportBatch, Product
from .selectors import in_stock, product_queryset, search_products, with_stock

CATALOG_PARAMS = [OpenApiParameter(n, OpenApiTypes.STR) for n in ("search", "code", "brand", "category", "vehicle", "manufacturer", "featured", "ordering")]


class VehicleRefSerializer(serializers.ModelSerializer):
    manufacturer = serializers.CharField(source="manufacturer.name")

    class Meta:
        model = VehicleModel
        fields = ["id", "name", "slug", "manufacturer", "year_from", "year_to"]


class PublicProductSerializer(serializers.ModelSerializer):
    """No price and no stock: those are only for approved customers."""

    brand_name = serializers.CharField(source="brand.name")
    category_name = serializers.CharField(source="category.name")
    parent_category_name = serializers.CharField(source="category.parent.name", default=None)
    images = serializers.SerializerMethodField()
    vehicles = VehicleRefSerializer(many=True)

    class Meta:
        model = Product
        fields = ["id", "name", "sku", "brand", "brand_name", "category", "category_name", "parent_category_name", "part_type",
                  "technical_code", "pack_info", "unit", "description", "min_order_quantity", "images", "vehicles"]

    def get_images(self, obj) -> list[str]:
        return [i.file.url for i in obj.images.all()]


class PortalProductListSerializer(serializers.ListSerializer):
    def to_representation(self, data):
        products = list(data)
        self.child.context["prices"] = catalog_prices(self.child.context["customer"], products)
        return super().to_representation(products)


class PortalProductSerializer(PublicProductSerializer):
    """Shows only the price that applies to the signed-in customer, never the other tiers."""

    available_quantity = serializers.IntegerField()
    price = serializers.SerializerMethodField()

    class Meta(PublicProductSerializer.Meta):
        fields = [*PublicProductSerializer.Meta.fields, "supply", "available_quantity", "price"]
        list_serializer_class = PortalProductListSerializer

    def get_price(self, obj) -> dict | None:
        prices = self.context.get("prices")
        if prices is None:
            prices = catalog_prices(self.context["customer"], [obj])
        return prices[obj.pk]


ORDERINGS = {"name": "name", "-name": "-name", "newest": "-id", "sku": "sku", "-sku": "-sku"}


class PublicProductListView(ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = PublicProductSerializer
    filter_backends = []

    def get_queryset(self):
        qs = search_products(product_queryset().filter(status=Product.Status.ACTIVE), self.request.query_params)
        return qs.order_by(ORDERINGS.get(self.request.query_params.get("ordering"), "-id"))

    @extend_schema(parameters=CATALOG_PARAMS)
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class PublicProductDetailView(RetrieveAPIView):
    permission_classes = [AllowAny]
    serializer_class = PublicProductSerializer
    queryset = product_queryset().filter(status=Product.Status.ACTIVE)


class PublicTaxonomyView(APIView):
    """Brands, categories and vehicles that the catalog filters need, in one call."""

    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        active = Q(products__status="active")
        brands = Brand.objects.filter(is_active=True).select_related("logo").annotate(n=Count("products", filter=active)).order_by("sort_order", "name")
        categories = Category.objects.filter(is_active=True).select_related("image").annotate(n=Count("products", filter=active)).order_by("sort_order", "name")
        makers = VehicleManufacturer.objects.filter(is_active=True).select_related("logo")
        models = VehicleModel.objects.filter(is_active=True, manufacturer__is_active=True).select_related("image").annotate(
            n=Count("products", filter=active, distinct=True)).order_by(*VehicleModel._meta.ordering)
        return Response({
            "brands": [{"id": b.pk, "name": b.name, "slug": b.slug, "country": b.country, "description": b.description,
                        "logo": b.logo.url if b.logo else None, "product_count": b.n, "in_price_menu": b.in_price_menu,
                        "price_list_at": b.price_list_at} for b in brands],
            "categories": [{"id": c.pk, "name": c.name, "slug": c.slug, "parent": c.parent_id, "description": c.description,
                            "image": c.image.url if c.image else None, "product_count": c.n} for c in categories],
            "manufacturers": [{"id": m.pk, "name": m.name, "slug": m.slug, "logo": m.logo.url if m.logo else None} for m in makers],
            "vehicles": [{"id": v.pk, "manufacturer": v.manufacturer_id, "name": v.name, "slug": v.slug, "brand": v.brand,
                          "image": v.image.url if v.image else None, "year_from": v.year_from, "year_to": v.year_to,
                          "description": v.description, "product_count": v.n} for v in models],
        })


class VehicleCategoriesView(APIView):
    """Step three of the vehicle catalog: categories that have a part for this vehicle."""

    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request, pk):
        rows = (Product.objects.filter(status="active", vehicles=pk).values("category_id", "category__name", "category__parent__name")
                .annotate(count=Count("id")).order_by("category__sort_order", "category__name"))
        return Response([{"id": r["category_id"], "name": r["category__name"], "parent": r["category__parent__name"], "product_count": r["count"]}
                         for r in rows])


class PortalCatalogMixin:
    permission_code = "portal.catalog"
    serializer_class = PortalProductSerializer
    filter_backends = []

    def customer(self):
        customer = approved_customer(self.request.user)
        if customer is None:
            self.permission_denied(self.request, message="حساب شما هنوز تأیید نشده است.")
        return customer

    def get_queryset(self):
        qs = with_stock(product_queryset().filter(status=Product.Status.ACTIVE))
        qs = search_products(qs, self.request.query_params)
        if self.request.query_params.get("in_stock") == "true":
            qs = in_stock(qs)
        return qs.order_by(ORDERINGS.get(self.request.query_params.get("ordering"), "-id"))

    def get_serializer_context(self):
        if getattr(self, "swagger_fake_view", False):
            return super().get_serializer_context()
        return super().get_serializer_context() | {"customer": self.customer()}


class PortalProductListView(PortalCatalogMixin, ListAPIView):
    @extend_schema(parameters=[*CATALOG_PARAMS, OpenApiParameter("in_stock", OpenApiTypes.BOOL)])
    def get(self, request, *args, **kwargs):
        self.customer()
        return super().get(request, *args, **kwargs)


class PortalProductDetailView(PortalCatalogMixin, RetrieveAPIView):
    pass


class PortalProductExportView(PortalCatalogMixin, APIView):
    """The price list as Excel, with only the price of the signed-in customer."""

    @extend_schema(parameters=CATALOG_PARAMS, responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    def get(self, request):
        customer, rows = self.customer(), []
        products = list(self.get_queryset()[:20000])
        prices = catalog_prices(customer, products)
        for p in products:
            price = prices[p.pk]
            rows.append([p.sku, p.name, p.brand.name, p.category.name, p.technical_code, p.unit, p.pack_info, Decimal(price["unit_price"]) if price else None,
                         "ناموجود" if p.shortage(1) else "موجود"])
        return xlsx_response(["کد کالا", "نام کالا", "برند", "دسته", "مشخصه فنی", "واحد", "تعداد در بسته", "قیمت شما (ریال)", "موجودی"], rows, "price-list", "لیست قیمت")


# ---------------------------------------------------------------- staff
class ProductSerializer(PublicProductSerializer):
    barcodes = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display")
    physical_quantity = serializers.IntegerField(default=0)
    reserved_quantity = serializers.IntegerField(default=0)
    available_quantity = serializers.IntegerField(default=0)
    prices = serializers.SerializerMethodField()
    image_ids = serializers.SerializerMethodField()

    class Meta(PublicProductSerializer.Meta):
        fields = [*PublicProductSerializer.Meta.fields, "barcodes", "status", "status_display", "supply", "is_featured", "parsian_code",
                  "last_inventory_sync", "physical_quantity", "reserved_quantity", "available_quantity", "prices", "image_ids", "created_at"]

    def get_barcodes(self, obj) -> list[str]:
        return [b.code for b in obj.barcodes.all()]

    def get_image_ids(self, obj) -> list[str]:
        return [str(i.file_id) for i in obj.images.all()]

    def get_prices(self, obj) -> dict | None:
        if not has_permission(self.context["request"].user, "prices.view"):
            return None
        prices = {p.tier: str(p.amount) for p in obj.prices.all()}
        return {t: prices.get(t) for t in PriceTier.values}


class ProductWriteSerializer(serializers.ModelSerializer):
    barcodes = serializers.ListField(child=serializers.CharField(max_length=60), required=False)
    images = serializers.ListField(child=FileUrlField(), required=False, max_length=12)
    vehicles = serializers.PrimaryKeyRelatedField(queryset=VehicleModel.objects.all(), many=True, required=False)
    prices = serializers.DictField(child=serializers.DecimalField(20, 0, min_value=0, allow_null=True), required=False)

    class Meta:
        model = Product
        fields = ["name", "sku", "brand", "category", "part_type", "technical_code", "pack_info", "supply", "unit", "description", "min_order_quantity", "status",
                  "is_featured", "parsian_code", "barcodes", "images", "vehicles", "prices"]
        extra_kwargs = {"min_order_quantity": {"min_value": 1}}

    def validate_prices(self, value):
        if set(value) - set(PriceTier.values):
            raise serializers.ValidationError("گروه قیمت ناشناخته است.")
        return value


class ImportOptionsSerializer(serializers.Serializer):
    brand = serializers.PrimaryKeyRelatedField(queryset=Brand.objects.all(), required=False, allow_null=True)
    create_missing = serializers.BooleanField(required=False, default=False)
    unit = serializers.ChoiceField(["toman", "rial"], required=False, default="toman")


class ImportSerializer(serializers.ModelSerializer):
    rows = serializers.SerializerMethodField()

    def get_rows(self, obj) -> list[dict]:
        """A price list has thousands of rows; the page shows the first ones and the ones with errors."""
        errors = [r for r in obj.rows if r["action"] == "error"][:300]
        return sorted([*[r for r in obj.rows if r["action"] != "error"][:300], *errors], key=lambda r: r["row"])

    class Meta:
        model = ImportBatch
        fields = ["id", "filename", "status", "summary", "rows", "created_at"]


class ProductViewSet(mixins.DestroyModelMixin, ReadViewSet):
    serializer_class = ProductSerializer
    permission_map = {"list": "products.view", "create": "products.create", "update": "products.update", "destroy": "products.delete",
                      "import_preview": "products.import", "import_commit": "products.import", "import_template": "products.import"}
    filterset_fields = ["status", "is_featured", "supply"]
    ordering_fields = ["name", "sku", "created_at", "available_quantity", "physical_quantity"]

    def get_queryset(self):
        from apps.inventory.models import Inventory

        qs = search_products(with_stock(product_queryset().prefetch_related("prices")), self.request.query_params)
        if self.request.query_params.get("stock") == "out":
            qs = qs.exclude(supply="available").filter(Q(supply="unavailable") | Q(available_quantity__lte=0))
        elif self.request.query_params.get("stock") == "low":
            low = Inventory.objects.filter(product=OuterRef("pk")).filter(physical__lte=F("reserved") + F("safety_stock") + F("low_stock_threshold"))
            qs = qs.filter(Exists(low))
        return qs

    def filter_queryset(self, queryset):
        # Text search is already applied by search_products.
        for backend in self.filter_backends:
            if backend.__name__ != "NormalizedSearchFilter":
                queryset = backend().filter_queryset(self.request, queryset, self)
        return queryset

    def _save(self, request, product=None):
        data = ProductWriteSerializer(product, data=request.data, partial=product is not None)
        data.is_valid(raise_exception=True)
        values = dict(data.validated_data)
        prices = values.pop("prices", None)
        if prices is not None and not has_permission(request.user, "prices.update"):
            self.permission_denied(request, message="شما مجوز تغییر قیمت را ندارید.")

        with transaction.atomic():
            product = services.save_product(product, **values)
            if prices is not None:
                set_prices(product, prices, user=request.user)
        return self.get_serializer(self.get_queryset().get(pk=product.pk)).data

    @extend_schema(request=ProductWriteSerializer, responses=ProductSerializer)
    def create(self, request):
        return Response(self._save(request), status=201)

    @extend_schema(request=ProductWriteSerializer, responses=ProductSerializer)
    def partial_update(self, request, pk=None):
        return Response(self._save(request, self.get_object()))

    def perform_destroy(self, instance):

        old, pk = snapshot(instance), instance.pk
        try:
            instance.delete()
        except ProtectedError:
            raise BusinessError("این کالا در سفارش یا انبار سابقه دارد و حذف نمی‌شود؛ آن را غیرفعال کنید.") from None
        audit("product.delete", entity="products.Product", entity_id=pk, old=old)

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=False, methods=["get"])
    def export(self, request):
        """Same columns as the import file, so an export can be edited and imported again."""
        show = has_permission(request.user, "prices.view")
        rows = []
        for p in self.filter_queryset(self.get_queryset())[:20000]:
            prices = {x.tier: x.amount for x in p.prices.all()} if show else {}
            codes = list(p.barcodes.all())
            rows.append([p.sku, p.name, p.brand.name, p.category.name, p.part_type, codes[0].code if codes else "",
                         prices.get("base"), prices.get("credit"), prices.get("cash"), p.min_order_quantity, p.parsian_code or "",
                         p.unit, p.pack_info, p.technical_code, {"available": "موجود", "unavailable": "ناموجود"}.get(p.supply, ""),
                         p.physical_quantity, p.reserved_quantity, p.available_quantity])
        headers = [t for _, t in importing.COLUMNS] + ["موجودی فیزیکی", "رزروشده", "قابل فروش"]
        return xlsx_response(headers, rows, "products", "محصولات")

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=False, methods=["get"], url_path="import/template")
    def import_template(self, request):
        return xlsx_response([t for _, t in importing.COLUMNS], [], "products-template", "محصولات")

    @extend_schema(request={"multipart/form-data": {"type": "object", "properties": {
        "file": {"type": "string", "format": "binary"}, "brand": {"type": "integer"}, "create_missing": {"type": "boolean"},
        "unit": {"type": "string", "enum": ["toman", "rial"]}}}}, responses=ImportSerializer)
    @action(detail=False, methods=["post"], url_path="import/preview", parser_classes=[MultiPartParser])
    def import_preview(self, request):
        if "file" not in request.FILES:
            raise serializers.ValidationError({"file": ["فایلی انتخاب نشده است."]})
        options = ImportOptionsSerializer(data=request.data)
        options.is_valid(raise_exception=True)
        if options.validated_data.get("create_missing") and not has_permission(request.user, "catalog.manage"):
            self.permission_denied(request, message="شما مجوز ساخت برند و دسته را ندارید.")
        return Response(ImportSerializer(importing.preview(request.FILES["file"], request.user, **options.validated_data)).data, status=201)

    @extend_schema(request=None, responses=ImportSerializer)
    @action(detail=False, methods=["post"], url_path=r"import/(?P<batch_id>\d+)/commit")
    def import_commit(self, request, batch_id=None):
        batch = importing.commit(batch_id, request.user, with_prices=has_permission(request.user, "prices.update"))
        return Response(ImportSerializer(batch).data)
