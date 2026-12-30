from django.db.models import F, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce, Greatest

from apps.common.text import normalize

from .models import Product


def in_stock(queryset):
    """Counted goods with something left, and goods a supplier's list calls available."""
    return queryset.filter(Q(supply=Product.Supply.AVAILABLE) | Q(supply=Product.Supply.STOCK, available_quantity__gt=0))


def _stock(expression):
    from apps.inventory.models import Inventory

    rows = Inventory.objects.filter(product=OuterRef("pk"), warehouse__is_active=True).order_by().values("product")
    return Coalesce(Subquery(rows.annotate(total=Sum(expression)).values("total")), 0)


def with_stock(queryset):
    return queryset.annotate(
        physical_quantity=_stock(F("physical")),
        reserved_quantity=_stock(F("reserved")),
        available_quantity=_stock(Greatest(F("physical") - F("reserved") - F("safety_stock"), 0)),
    )


def product_queryset():
    return Product.objects.select_related("brand", "category__parent").prefetch_related(
        "images__file", "barcodes", "vehicles__manufacturer")


def search_products(queryset, params):
    """Combined catalog filter shared by the public site, portals and quick order."""
    for term in normalize(params.get("search", "")).split()[:8]:
        queryset = queryset.filter(search_text__contains=term)
    if code := normalize(params.get("code", "")):
        queryset = queryset.filter(Q(sku__icontains=code) | Q(barcodes__code__icontains=code)).distinct()

    def ids(key):
        return [int(v) for v in params.get(key, "").split(",") if v.strip().isdigit()]

    if brand := ids("brand"):
        queryset = queryset.filter(brand_id__in=brand)
    if category := ids("category"):
        queryset = queryset.filter(Q(category_id__in=category) | Q(category__parent_id__in=category))
    if vehicle := ids("vehicle"):
        queryset = queryset.filter(pk__in=Product.vehicles.through.objects.filter(vehicle_id__in=vehicle).values("product"))
    if manufacturer := ids("manufacturer"):
        queryset = queryset.filter(
            pk__in=Product.vehicles.through.objects.filter(vehicle__manufacturer_id__in=manufacturer).values("product"))
    if params.get("featured") == "true":
        queryset = queryset.filter(is_featured=True)
    return queryset
