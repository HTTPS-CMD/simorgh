from django.db import transaction

from apps.audit_logs.services import audit, snapshot
from apps.common.exceptions import BusinessError
from apps.common.text import ascii_digits, normalize

from .models import Product, ProductBarcode, ProductImage, ProductVehicle


def _search_text(product) -> str:
    parts = [product.name, product.sku, product.technical_code, product.part_type, product.brand.name, product.category.name]
    if product.category.parent:
        parts.append(product.category.parent.name)
    parts += [b.code for b in product.barcodes.all()]
    parts += [f"{v.manufacturer.name} {v.name}" for v in product.vehicles.all()]
    return normalize(" ".join(p for p in parts if p))


def refresh_search_text(**filters):
    qs = Product.objects.filter(**filters).distinct().select_related("brand", "category__parent").prefetch_related(
        "barcodes", "vehicles__manufacturer")
    products = list(qs)
    for product in products:
        product.search_text = _search_text(product)
    Product.objects.bulk_update(products, ["search_text"], batch_size=500)


@transaction.atomic
def save_product(product=None, *, barcodes=None, images=None, vehicles=None, **fields):
    created = product is None
    product = product or Product()
    old = None if created else snapshot(product)
    if "sku" in fields:
        fields["sku"] = ascii_digits(fields["sku"]).strip()
    if "parsian_code" in fields:
        fields["parsian_code"] = ascii_digits(fields["parsian_code"] or "").strip() or None
    for name, value in fields.items():
        setattr(product, name, value)
    product.save()
    if barcodes is not None:
        codes = list(dict.fromkeys(ascii_digits(b).strip() for b in barcodes if str(b).strip()))
        clash = ProductBarcode.objects.filter(code__in=codes).exclude(product=product).values_list("code", flat=True)
        if clash:
            raise BusinessError("این بارکد برای کالای دیگری ثبت شده است.", fields={"barcodes": [", ".join(clash)]})
        product.barcodes.exclude(code__in=codes).delete()
        have = set(product.barcodes.values_list("code", flat=True))
        ProductBarcode.objects.bulk_create([ProductBarcode(product=product, code=c) for c in codes if c not in have])
    if images is not None:
        product.images.all().delete()
        ProductImage.objects.bulk_create([ProductImage(product=product, file=f, sort_order=i) for i, f in enumerate(images)])
    if vehicles is not None:
        ProductVehicle.objects.filter(product=product).delete()
        ProductVehicle.objects.bulk_create([ProductVehicle(product=product, vehicle=v) for v in set(vehicles)])
    refresh_search_text(pk=product.pk)
    audit("product.create" if created else "product.update", product, old=old, new=snapshot(product))
    return product
