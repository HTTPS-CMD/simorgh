from decimal import Decimal, InvalidOperation
from io import BytesIO
from zipfile import BadZipFile

from django.db import transaction
from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from apps.audit_logs.services import audit
from apps.brands.models import Brand
from apps.categories.models import Category
from apps.common.exceptions import BusinessError
from apps.common.text import ascii_digits, normalize
from apps.pricing.models import PriceTier
from apps.pricing.services import set_prices

from .models import ImportBatch, Product, ProductBarcode
from .services import save_product

MAX_ROWS = 5000
COLUMNS = [
    ("sku", "کد محصول"), ("name", "نام محصول"), ("brand", "برند"), ("category", "دسته‌بندی"), ("part_type", "نوع قطعه"),
    ("barcode", "بارکد"), ("base", "قیمت پایه (ریال)"), ("credit", "قیمت اعتباری (ریال)"),
    ("cash", "قیمت نقدی (ریال)"), ("min_order_quantity", "حداقل سفارش"), ("parsian_code", "کد پارسیان"),
]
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


def parse(upload):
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
        for candidate in (normalize(title), key, normalize(OLD_TITLES.get(key, title))):
            if candidate in header:
                index[key] = header.index(candidate)
                break
    missing = [title for key, title in COLUMNS[:4] if key not in index]
    if missing:
        raise BusinessError("ستون‌های الزامی در فایل نیست: " + "، ".join(missing))
    rows = []
    for number, values in enumerate(iterator, 2):
        if not any(v not in (None, "") for v in values):
            continue
        if len(rows) >= MAX_ROWS:
            raise BusinessError(f"حداکثر {MAX_ROWS} ردیف در هر فایل پذیرفته می‌شود.")
        rows.append({"row": number, "data": {k: _text(values[i]) if i < len(values) else "" for k, i in index.items()}})
    if not rows:
        raise BusinessError("فایل هیچ ردیفی ندارد.")
    return rows


def validate(rows):
    brands = {normalize(b.name): b.pk for b in Brand.objects.all()}
    categories = {normalize(c.name): c.pk for c in Category.objects.order_by("-parent_id")}
    skus = dict(Product.objects.values_list("sku", "pk"))
    barcodes = dict(ProductBarcode.objects.values_list("code", "product_id"))
    parsian = dict(Product.objects.exclude(parsian_code=None).values_list("parsian_code", "pk"))
    seen, seen_barcode, seen_parsian = {}, {}, {}
    for item in rows:
        d, errors = item["data"], []
        for key in ("sku", "barcode", "parsian_code"):
            if key in d:
                d[key] = ascii_digits(d[key]).strip()
        sku = d["sku"]
        current = skus.get(sku)
        for key, title in COLUMNS[:4]:
            if not d.get(key):
                errors.append(f"{title} خالی است")
        if sku and sku in seen:
            errors.append(f"کد محصول با ردیف {seen[sku]} تکراری است")
        seen.setdefault(sku, item["row"])
        if d.get("brand") and normalize(d["brand"]) not in brands:
            errors.append("برند در سامانه تعریف نشده است")
        if d.get("category") and normalize(d["category"]) not in categories:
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
                d[key] = number
            except InvalidOperation:
                errors.append(f"{dict(COLUMNS)[key]} معتبر نیست")
        for key, limit in (("name", 200), ("sku", 60), ("barcode", 60), ("parsian_code", 60), ("part_type", 100)):
            if len(d.get(key) or "") > limit:
                errors.append(f"{dict(COLUMNS)[key]} بیش از حد طولانی است")
        item["errors"] = errors
        item["action"] = "error" if errors else ("update" if current else "create")
    return rows


def _summary(rows):
    count = {a: sum(r["action"] == a for r in rows) for a in ("create", "update", "error")}
    return {"total": len(rows), **count}


def preview(upload, user):
    rows = validate(parse(upload))
    return ImportBatch.objects.create(user=user, filename=upload.name[:200], rows=rows, summary=_summary(rows))


@transaction.atomic
def commit(batch_id, user, *, with_prices):
    """Valid rows are written, rows with errors are skipped. Everything is validated again at commit time."""
    batch = ImportBatch.objects.select_for_update().filter(pk=batch_id, user=user).first()
    if batch is None:
        raise BusinessError("پیش‌نمایش پیدا نشد.")
    if batch.status == ImportBatch.Status.COMMITTED:
        raise BusinessError("این فایل قبلاً ثبت شده است.")
    for row in batch.rows:
        row["data"] = {k: "" if v is None else str(v) for k, v in row["data"].items()}
    rows = validate(batch.rows)
    brands = {normalize(b.name): b for b in Brand.objects.all()}
    categories = {normalize(c.name): c for c in Category.objects.order_by("-parent_id")}
    products = {p.sku: p for p in Product.objects.filter(sku__in=[r["data"]["sku"] for r in rows])}
    for row in rows:
        if row["action"] == "error":
            continue
        d = row["data"]
        product = products.get(d["sku"])
        fields = {"sku": d["sku"], "name": d["name"], "brand": brands[normalize(d["brand"])], "category": categories[normalize(d["category"])]}
        for key in ("part_type", "min_order_quantity", "parsian_code"):
            if d.get(key):
                fields[key] = d[key]
        barcodes = None
        if d.get("barcode"):
            barcodes = [d["barcode"], *(product.barcodes.values_list("code", flat=True) if product else [])]
        product = save_product(product, barcodes=barcodes, **fields)
        prices = {tier: d[key] for key, tier in PRICE_KEYS.items() if d.get(key) is not None}
        if with_prices and prices:
            set_prices(product, prices, user=user, reason="ورود از اکسل")
    batch.rows, batch.summary, batch.status = rows, _summary(rows), ImportBatch.Status.COMMITTED
    batch.save()
    audit("product.import", batch, new=batch.summary, summary=batch.filename)
    return batch
