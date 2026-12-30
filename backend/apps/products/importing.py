"""Excel import: our own export format, and the price list a supplier sends (code, name, selling price, available or not)."""
from decimal import Decimal, InvalidOperation
from io import BytesIO
from zipfile import BadZipFile

from django.db import transaction
from django.utils import timezone
from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from apps.audit_logs.services import audit
from apps.brands.models import Brand
from apps.categories.models import Category
from apps.common.exceptions import BusinessError
from apps.common.slugs import unique_slug
from apps.common.text import ascii_digits, normalize
from apps.pricing.models import PriceTier
from apps.pricing.services import set_many_prices
from apps.vehicles.models import VehicleModel

from . import naming
from .models import ImportBatch, Product, ProductBarcode, ProductVehicle
from .services import refresh_search_text

MAX_ROWS = 30000
CHUNK = 1000
# A supplier writes 1 where there is no price yet. No part costs less than this, in either unit.
NO_PRICE_BELOW = 100
COLUMNS = [
    ("sku", "کد محصول"), ("name", "نام محصول"), ("brand", "برند"), ("category", "دسته‌بندی"), ("part_type", "نوع قطعه"),
    ("barcode", "بارکد"), ("base", "قیمت پایه (ریال)"), ("credit", "قیمت اعتباری (ریال)"),
    ("cash", "قیمت نقدی (ریال)"), ("min_order_quantity", "حداقل سفارش"), ("parsian_code", "کد پارسیان"),
    ("unit", "واحد"), ("pack_info", "تعداد در بسته"), ("technical_code", "مشخصه فنی"), ("supply", "وضعیت موجودی"),
]
REQUIRED = COLUMNS[:4]
# Titles used by suppliers. "قیمت فروش" marks the file as a price list, where an empty price means "no price".
SUPPLIER_TITLES = {"sku": ["کد کالا"], "name": ["نام کالا"], "category": ["گروه بندی سبد محصول"], "base": ["قیمت فروش"], "brand": ["گروهبندی برند"],
                   "unit": ["واحد سنجش"], "pack_info": ["کد دوم محصول"], "supply": ["موجودی", "موجودی قابل تعهد"]}
SUPPLY = {"موجود": Product.Supply.AVAILABLE, "ناموجود": Product.Supply.UNAVAILABLE}
LIMITS = {"name": 200, "sku": 60, "barcode": 60, "parsian_code": 60, "part_type": 100, "unit": 20, "pack_info": 60, "technical_code": 60}
# Files exported before the customer types changed.
OLD_TITLES = {"credit": "قیمت فروشنده (ریال)", "cash": "قیمت تعمیرکار (ریال)"}
PRICE_KEYS = {"base": PriceTier.BASE, "credit": PriceTier.CREDIT, "cash": PriceTier.CASH}


def _text(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = str(value).strip()
    return text[1:] if text[:2] in ("'=", "'+", "'-", "'@") else text


def _number(value):
    text = ascii_digits(value).replace(",", "").replace("٬", "").strip()
    if not text:
        return None
    number = Decimal(text)
    if not number.is_finite() or number < 0 or number != number.to_integral_value():
        raise InvalidOperation
    return int(number)


def parse(upload, brand=None):
    """Returns (rows, is_price_list). `brand` is used for files without a brand column."""
    if upload.size > 10 * 1024 * 1024:
        raise BusinessError("حجم فایل اکسل نباید بیشتر از ۱۰ مگابایت باشد.")
    try:
        sheet = load_workbook(BytesIO(upload.read()), read_only=True, data_only=True).active
        iterator = sheet.iter_rows(values_only=True)
        header = [normalize(h) for h in next(iterator, [])]
    except (InvalidFileException, BadZipFile, KeyError, ValueError, OSError):
        raise BusinessError("فایل اکسل خوانده نشد. فایل باید با فرمت xlsx باشد.") from None
    index = {}
    for key, title in COLUMNS:
        for candidate in (normalize(title), key, normalize(OLD_TITLES.get(key, title)), *map(normalize, SUPPLIER_TITLES.get(key, []))):
            if candidate in header:
                index[key] = header.index(candidate)
                break
    is_list = "قیمت فروش" in header
    missing = [title for key, title in REQUIRED if key not in index and not (key == "brand" and brand)]
    if missing == ["برند"]:
        raise BusinessError("این فایل ستون برند ندارد. برند لیست قیمت را انتخاب کنید.", fields={"brand": ["برند این لیست را انتخاب کنید."]})
    if missing:
        raise BusinessError("ستون‌های الزامی در فایل نیست: " + "، ".join(missing))
    rows = []
    for number, values in enumerate(iterator, 2):
        if not any(v not in (None, "") for v in values):
            continue
        if len(rows) >= MAX_ROWS:
            raise BusinessError(f"حداکثر {MAX_ROWS} ردیف در هر فایل پذیرفته می‌شود.")
        data = {k: _text(values[i]) if i < len(values) else "" for k, i in index.items()}
        if "brand" not in index:
            data["brand"] = brand.name
        rows.append({"row": number, "data": data})
    if not rows:
        raise BusinessError("فایل هیچ ردیفی ندارد.")
    return rows, is_list


def _tidy(rows, unit):
    """Supplier spelling and money unit to ours. Runs once, before the preview."""
    known = {normalize(b.import_label): b.name for b in Brand.objects.exclude(import_label="")}
    known |= {normalize(b.name): b.name for b in Brand.objects.all()}
    for item in rows:
        d = item["data"]
        d["label"] = d["brand"]
        if d["brand"]:
            d["brand"] = known.get(normalize(d["brand"])) or naming.brand_name(d["brand"])
        d["category"] = naming.category_name(d["category"])
        for key in ("technical_code", "pack_info"):
            d[key] = d.get(key, "").strip("()- ")
        if unit == "toman":
            try:
                price = _number(d["base"]) or 0
            except InvalidOperation:
                continue  # reported by validate
            if price >= NO_PRICE_BELOW:
                d["base"] = str(price * 10)


def validate(rows, *, create_missing=False, is_list=False):
    brands = {normalize(b.name): b.pk for b in Brand.objects.all()}
    categories = {normalize(c.name): c.pk for c in Category.objects.order_by("-parent_id")}
    skus = dict(Product.objects.values_list("sku", "pk"))
    barcodes = dict(ProductBarcode.objects.values_list("code", "product_id"))
    counted = set(Product.objects.filter(supply=Product.Supply.STOCK, inventories__isnull=False).values_list("sku", flat=True))
    parsian = dict(Product.objects.exclude(parsian_code=None).values_list("parsian_code", "pk"))
    seen, seen_barcode, seen_parsian = {}, {}, {}
    for item in rows:
        d, errors = item["data"], []
        for key in ("sku", "barcode", "parsian_code"):
            if key in d:
                d[key] = ascii_digits(d[key]).strip()
        sku = d["sku"]
        current = skus.get(sku)
        for key, title in REQUIRED:
            if not d.get(key):
                errors.append(f"{title} خالی است")
        if sku and sku in seen:
            errors.append(f"کد محصول با ردیف {seen[sku]} تکراری است")
        seen.setdefault(sku, item["row"])
        if d.get("brand") and normalize(d["brand"]) not in brands and not create_missing:
            errors.append("برند در سامانه تعریف نشده است")
        if d.get("category") and normalize(d["category"]) not in categories and not create_missing:
            errors.append("دسته‌بندی در سامانه تعریف نشده است")
        for key, known, in_file, title in (("barcode", barcodes, seen_barcode, "بارکد"), ("parsian_code", parsian, seen_parsian, "کد پارسیان")):
            value = d.get(key)
            if not value:
                continue
            if value in known and known[value] != current:
                errors.append(f"{title} برای کالای دیگری ثبت شده است")
            if value in in_file:
                errors.append(f"{title} با ردیف {in_file[value]} تکراری است")
            in_file.setdefault(value, item["row"])
        for key in (*PRICE_KEYS, "min_order_quantity"):
            try:
                number = _number(d.get(key, ""))
                if key == "min_order_quantity" and number == 0:
                    raise InvalidOperation
                if is_list and key == "base" and (number or 0) < NO_PRICE_BELOW:
                    number = 0
                d[key] = number
            except InvalidOperation:
                errors.append(f"{dict(COLUMNS)[key]} معتبر نیست")
        if d.get("supply"):
            if (word := normalize(d["supply"])) not in SUPPLY and d["supply"] not in Product.Supply.values:
                errors.append("وضعیت موجودی باید «موجود» یا «ناموجود» باشد")
            elif sku in counted:
                d["supply"] = ""  # The warehouse counts this one, and its number is better than a word.
            else:
                d["supply"] = SUPPLY.get(word, d["supply"])
        for key, limit in LIMITS.items():
            if len(d.get(key) or "") > limit:
                errors.append(f"{dict(COLUMNS)[key]} بیش از حد طولانی است")
        item["errors"] = errors
        item["action"] = "error" if errors else ("update" if current else "create")
    return rows


def _summary(rows):
    count = {a: sum(r["action"] == a for r in rows) for a in ("create", "update", "error")}
    return {"total": len(rows), **count}


def _new_names(rows):
    """Brands and categories that the import would have to create."""
    used = {k: {normalize(r["data"][k]): r["data"][k] for r in rows if r["action"] != "error"} for k in ("brand", "category")}
    return {k: sorted(name for key, name in used[k].items() if key not in {normalize(n) for n in model.objects.values_list("name", flat=True)})
            for k, model in (("brand", Brand), ("category", Category))}


def preview(upload, user, *, brand=None, create_missing=False, unit="toman"):
    """`unit` is the money unit of a supplier's list, which the file does not say. Our own export is always in Rial."""
    rows, is_list = parse(upload, brand)
    if is_list:
        _tidy(rows, unit)
    options = {"create_missing": create_missing, "is_list": is_list}
    rows = validate(rows, **options)
    summary = _summary(rows)
    if create_missing:
        new = _new_names(rows)
        summary |= {"new_brands": new["brand"], "new_categories": new["category"]}
    return ImportBatch.objects.create(user=user, filename=upload.name[:200], rows=rows, summary=summary, options=options)


def _create_missing(rows):
    new = _new_names(rows)
    labels = {r["data"]["brand"]: r["data"].get("label", "") for r in rows}
    for model, names in ((Brand, new["brand"]), (Category, new["category"])):
        for name in names:
            extra = {"import_label": labels[name][:100]} if model is Brand and labels[name] != name else {}
            audit("catalog.create", model.objects.create(name=name, slug=unique_slug(model, name), **extra), new={"name": name}, summary="ورود از اکسل")


@transaction.atomic
def commit(batch_id, user, *, with_prices):
    """Valid rows are written, rows with errors are skipped. Everything is validated again at commit time.

    Writes in bulk: a price list has thousands of rows. The batch is audited as one event, prices keep their own history.
    """
    batch = ImportBatch.objects.select_for_update().filter(pk=batch_id, user=user).first()
    if batch is None:
        raise BusinessError("پیش‌نمایش پیدا نشد.")
    if batch.status == ImportBatch.Status.COMMITTED:
        raise BusinessError("این فایل قبلاً ثبت شده است.")
    for row in batch.rows:
        row["data"] = {k: "" if v is None else str(v) for k, v in row["data"].items()}
    rows = validate(batch.rows, **batch.options)
    good = [r["data"] for r in rows if r["action"] != "error"]
    if batch.options.get("create_missing"):
        _create_missing(rows)
    names = ({normalize(b.name): b for b in Brand.objects.all()}, {normalize(c.name): c for c in Category.objects.order_by("-parent_id")})
    find = naming.vehicle_matcher(VehicleModel.objects.exclude(keywords="").values_list("pk", "keywords"))
    touched = set()
    for start in range(0, len(good), CHUNK):
        touched |= _write(good[start:start + CHUNK], *names, find, user=user, with_prices=with_prices, reason=f"ورود از اکسل: {batch.filename}"[:200])
    if batch.options.get("is_list"):
        Brand.objects.filter(pk__in=touched).update(price_list_at=timezone.now())
    batch.rows, batch.summary, batch.status = rows, batch.summary | _summary(rows), ImportBatch.Status.COMMITTED
    batch.save()
    audit("product.import", batch, new=_summary(rows), summary=batch.filename)
    return batch


def _write(good, brands, categories, find, *, user, with_prices, reason):
    """One part of the file, so that the memory in use does not grow with the list. Returns the ids of its brands."""
    products = {p.sku: p for p in Product.objects.select_for_update().filter(sku__in=[d["sku"] for d in good])}
    new, changed = [], []
    for d in good:
        product = products.get(d["sku"])
        values = {"name": d["name"], "brand": brands[normalize(d["brand"])], "category": categories[normalize(d["category"])],
                  **{key: d[key] for key in ("part_type", "min_order_quantity", "parsian_code", "unit", "pack_info", "technical_code", "supply") if d.get(key)}}
        if product is None:
            product = products[d["sku"]] = Product(sku=d["sku"])
            new.append(product)
        elif any(getattr(product, f"{k}_id") != v.pk if k in ("brand", "category") else getattr(product, k) != v for k, v in values.items()):
            changed.append(product)
        for key, value in values.items():
            setattr(product, key, value)
        product.updated_at = timezone.now()
    Product.objects.bulk_create(new)
    # Most of a new edition of a list is the same goods with other prices.
    Product.objects.bulk_update(changed, [
        "name", "brand", "category", "part_type", "min_order_quantity", "parsian_code", "unit", "pack_info", "technical_code", "supply", "updated_at"], batch_size=250)
    have = set(ProductBarcode.objects.filter(product__in=products.values()).values_list("code", flat=True))
    barcodes = [ProductBarcode(product=products[d["sku"]], code=d["barcode"]) for d in good if d.get("barcode") and d["barcode"] not in have]
    ProductBarcode.objects.bulk_create(barcodes)
    linked = _link_vehicles(products.values(), find)
    if with_prices:
        set_many_prices({products[d["sku"]].pk: {tier: d[key] for key, tier in PRICE_KEYS.items() if d.get(key) is not None} for d in good}, user=user, reason=reason)
    refresh_search_text(pk__in={p.pk for p in [*new, *changed]} | {b.product_id for b in barcodes} | linked)
    return {p.brand_id for p in products.values()}


def _link_vehicles(products, find):
    """Only for products without any vehicle, so a choice made in the panel is never changed. Returns the products that got one."""
    linked = set(ProductVehicle.objects.filter(product__in=products).values_list("product_id", flat=True))
    rows = [ProductVehicle(product=p, vehicle_id=v) for p in products if p.pk not in linked for v in find(p.name, p.brand.name)]
    ProductVehicle.objects.bulk_create(rows, batch_size=2000)
    return {r.product_id for r in rows}
