"""Works out what search engines see for every public page, and how good it is.

The public site, the previews in the panel and the scores all use `resolve`, so they can never disagree.
"""
import hashlib
import re
from dataclasses import dataclass
from urllib.parse import quote, unquote

from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, F, Max, Q
from django.utils import timezone
from django.utils.text import slugify

from apps.audit_logs.services import audit, snapshot
from apps.brands.models import Brand
from apps.categories.models import Category
from apps.common.exceptions import BusinessError
from apps.common.text import normalize
from apps.products.models import Product, ProductImage
from apps.system_settings.services import all_settings
from apps.vehicles.models import VehicleManufacturer, VehicleModel

from .models import MissingPage, Redirect, SeoMeta

# path -> (name in the panel, default title, default description)
PAGES = {
    "/": ("صفحهٔ اصلی", "پخش عمدهٔ لوازم یدکی خودرو", "پخش عمدهٔ لوازم یدکی خودرو برای فروشگاه‌ها و تعمیرگاه‌های سراسر کشور؛ سفارش آنلاین، پیگیری ارسال و حساب مالی شفاف."),
    "/catalog": ("کاتالوگ", "کاتالوگ قطعات یدکی بر اساس خودرو", "خودروساز و مدل خودرو را انتخاب کنید و قطعات یدکی سازگار با همان خودرو را با کد، برند و دسته ببینید."),
    "/products": ("همهٔ قطعات", "همهٔ قطعات یدکی خودرو", "جستجوی لوازم یدکی خودرو با کد قطعه، نام، دسته، برند و مدل خودرو در کاتالوگ پخش عمدهٔ ما."),
    "/brands": ("برندهای قطعه", "برندهای لوازم یدکی", "فهرست برندهای لوازم یدکی که پخش می‌کنیم؛ هر برند را باز کنید و قطعات و خودروهای سازگار آن را ببینید."),
    "/about": ("دربارهٔ ما", "دربارهٔ ما", "با شرکت، شیوهٔ همکاری با فروشگاه‌ها و تعمیرگاه‌ها و استان‌های تحت پوشش پخش لوازم یدکی ما آشنا شوید."),
    "/contact": ("تماس با ما", "تماس با ما", "تلفن، نشانی و فرم تماس با واحد فروش لوازم یدکی. پیام بگذارید تا با شمارهٔ موبایل شما تماس بگیریم."),
    "/cooperate": ("درخواست همکاری", "درخواست همکاری فروشگاه و تعمیرگاه", "ثبت‌نام فروشگاه لوازم یدکی یا تعمیرگاه برای خرید عمدهٔ قطعه با قیمت همکاری و خرید اعتباری."),
}
SEPARATORS = {"pipe": "|", "dash": "-", "dot": "•", "arrow": "›"}
MODELS = {"category": Category, "brand": Brand, "manufacturer": VehicleManufacturer, "vehicle": VehicleModel}
KINDS = ("page", "product", *MODELS)
VARIABLES = re.compile(r"%(title|sep|sitename|sku|brand|category|maker)%")


@dataclass
class Item:
    """One public page before any template is applied."""

    kind: str
    key: str
    name: str
    path: str
    values: dict
    content: str = ""
    image: str | None = None
    updated: object = None
    defaults: tuple = ("", "")
    slug: str | None = None


def site():
    return {k: v for k, v in all_settings().items() if k.startswith(("seo.", "company."))}


def _path(*parts):
    return "/" + "/".join(quote(p) for p in parts)


def item_of(kind, obj) -> Item:
    if kind == "page":
        name, title, description = PAGES[obj]
        return Item(kind, obj, name, obj, {"title": title}, defaults=(title, description))
    base = {"key": str(obj.pk), "name": obj.name, "updated": obj.updated_at}
    if kind == "product":
        cars = [v.name for v in obj.vehicles.all()]
        image = next((i.file.url for i in obj.images.all()), None)
        return Item(kind, path=f"/products/{obj.pk}", values={"title": obj.name, "sku": obj.sku, "brand": obj.brand.name, "category": obj.category.name},
                    content=" ".join([obj.name, obj.description, *cars]), image=image, **base)
    picture = getattr(obj, "logo", None) or getattr(obj, "image", None)
    values, content = {"title": obj.name}, f"{obj.name} {getattr(obj, 'description', '')}"
    if kind == "vehicle":
        values["maker"], path = obj.manufacturer.name, _path("catalog", obj.manufacturer.slug, obj.slug)
        content = f"{obj.manufacturer.name} {content}"
    else:
        path = _path({"category": "categories", "brand": "brands", "manufacturer": "catalog"}[kind], obj.slug)
    return Item(kind, path=path, values=values, content=content, image=picture.url if picture else None, slug=obj.slug, **base)


def queryset(kind):
    if kind == "product":
        return Product.objects.filter(status=Product.Status.ACTIVE).select_related("brand", "category").prefetch_related("vehicles", "images__file").order_by("name", "pk")
    rows = MODELS[kind].objects.filter(is_active=True)
    if kind == "vehicle":
        return rows.filter(manufacturer__is_active=True).select_related("manufacturer", "image").order_by("manufacturer__sort_order", "sort_order", "pk")
    return rows.select_related("image" if kind == "category" else "logo").order_by("sort_order", "pk")


def find(kind, key) -> Item | None:
    if kind == "page":
        return item_of(kind, key) if key in PAGES else None
    if kind not in KINDS or not str(key).isdigit():
        return None
    obj = queryset(kind).filter(pk=key).first()
    return item_of(kind, obj) if obj else None


def expand(template, item, values):
    known = {**item.values, "sep": SEPARATORS[values["seo.separator"]], "sitename": values["company.name"]}
    text = VARIABLES.sub(lambda m: str(known.get(m[1], "")), template)
    return re.sub(r"\s+", " ", text).replace("()", "").strip(" ،" + "".join(SEPARATORS.values()))


def resolve(item: Item, meta: SeoMeta | None, values) -> dict:
    meta = meta or SeoMeta(kind=item.kind, key=item.key)
    title = meta.title or values.get(f"seo.title_{item.kind}") or "%title% %sep% %sitename%"
    description = meta.description or item.defaults[1] or values.get(f"seo.desc_{item.kind}", "")
    title, description = expand(title, item, values), expand(description, item, values)
    image = meta.og_image.url if meta.og_image else item.image
    if not image and values["seo.og_image"]:
        image = f"/api/files/{values['seo.og_image']}/"
    hidden = meta.noindex or values.get(f"seo.noindex_{item.kind}", False) or values["seo.block_all"]
    return {
        "kind": item.kind, "key": item.key, "path": item.path, "title": title, "description": description, "canonical": meta.canonical or item.path,
        "index": not hidden, "follow": not meta.nofollow and not values["seo.block_all"], "image": image,
        "og_title": expand(meta.og_title, item, values) or title, "og_description": expand(meta.og_description, item, values) or description,
    }


# ------------------------------------------------------------------ analysis
def _words(text):
    return [w for w in re.split(r"[\s،.,؛:()/|•›-]+", normalize(text)) if w]


def _has(text, keyword):
    return f" {' '.join(_words(keyword))} " in f" {' '.join(_words(text))} "


def analyze(item: Item, meta: SeoMeta | None, values, repeated=()) -> dict:
    """The checks editors know from WordPress SEO plugins. `repeated` holds keywords used by more than one page."""
    seen, keyword = resolve(item, meta, values), (meta.keyword.strip() if meta else "")
    title, description = seen["title"], seen["description"]
    checks = []

    def check(group, weight, passed, good, bad, half=False):
        state = "good" if passed else "ok" if half else "bad"
        checks.append({"group": group, "state": state, "text": good if passed else bad, "weight": weight})

    check("keyword", 10, keyword, "کلیدواژهٔ اصلی مشخص است.", "کلیدواژهٔ اصلی را بنویسید.")
    if keyword:
        check("keyword", 15, _has(title, keyword), "کلیدواژه در عنوان هست.", "کلیدواژه در عنوان نیست.")
        check("keyword", 5, _has(" ".join(_words(title)[:6]), keyword), "کلیدواژه نزدیک ابتدای عنوان است.", "کلیدواژه را به ابتدای عنوان نزدیک کنید.", half=True)
        check("keyword", 10, _has(description, keyword), "کلیدواژه در توضیح هست.", "کلیدواژه در توضیح نیست.")
        if item.slug is not None:
            check("keyword", 5, _has(unquote(item.path), keyword), "کلیدواژه در نشانی صفحه هست.", "کلیدواژه در نشانی صفحه نیست.", half=True)
        if item.kind != "page":
            check("keyword", 10, _has(item.content, keyword), "کلیدواژه در متن صفحه هست.", "کلیدواژه در متن صفحه نیست.")
        check("keyword", 5, normalize(keyword) not in repeated, "این کلیدواژه فقط برای همین صفحه است.", "این کلیدواژه برای صفحهٔ دیگری هم ثبت شده است.")
    length = len(title)
    check("title", 10, 30 <= length <= 60, "طول عنوان مناسب است.", "عنوان کوتاه است؛ دست‌کم ۳۰ نویسه بنویسید." if length < 30 else "عنوان بلند است و در نتایج بریده می‌شود؛ تا ۶۰ نویسه کافی است.", half=20 <= length <= 70)
    length = len(description)
    check("description", 10, 80 <= length <= 160, "طول توضیح مناسب است.", "توضیح کوتاه است؛ دست‌کم ۸۰ نویسه بنویسید." if length < 80 else "توضیح بلند است؛ تا ۱۶۰ نویسه کافی است.", half=50 <= length <= 200)
    if item.kind != "page":
        count = len(_words(item.content))
        check("content", 15, count >= 60, "متن صفحه کافی است.", "متن معرفی کوتاه است؛ چند جملهٔ مفید دربارهٔ کاربرد و سازگاری بنویسید.", half=count >= 25)
        check("content", 10, item.image, "صفحه تصویر دارد.", "صفحه تصویر ندارد.")
    check("social", 5, seen["image"], "تصویر اشتراک‌گذاری مشخص است.", "برای اشتراک‌گذاری تصویری انتخاب نشده است.")
    check("index", 10, seen["index"], "موتورهای جستجو می‌توانند صفحه را ایندکس کنند.", "صفحه از موتورهای جستجو پنهان است.")
    points = {"good": 1, "ok": 0.5, "bad": 0}
    total = sum(c["weight"] for c in checks)
    score = round(100 * sum(c["weight"] * points[c["state"]] for c in checks) / total)
    if not keyword:
        score = min(score, 50)  # without a keyword there is nothing to judge the page by
    return {"score": score, "checks": [{k: c[k] for k in ("group", "state", "text")} for c in checks]}


def repeated_keywords():
    counts = {}
    for keyword in SeoMeta.objects.exclude(keyword="").values_list("keyword", flat=True):
        counts[normalize(keyword)] = counts.get(normalize(keyword), 0) + 1
    return {k for k, n in counts.items() if n > 1}


def metas(kind=None) -> dict:
    rows = SeoMeta.objects.select_related("og_image")
    return {(m.kind, m.key): m for m in (rows.filter(kind=kind) if kind else rows)}


def every_item(kinds=KINDS):
    for kind in kinds:
        yield from (item_of(kind, obj) for obj in (PAGES if kind == "page" else queryset(kind).iterator(chunk_size=1000)))


def _scores(values):
    """Reads every page, which takes seconds in a large catalogue. Kept until a setting or a page's SEO changes, ten minutes at most."""
    state = SeoMeta.objects.aggregate(n=Count("pk"), last=Max("updated_at"))
    key = "seo:scores:" + hashlib.sha256(repr((sorted(values.items(), key=lambda v: v[0]), state["n"], state["last"])).encode()).hexdigest()
    return cache.get_or_set(key, lambda: _score_all(values), 600)


def _score_all(values):
    written, repeated = metas(), repeated_keywords()
    groups, weak, titles = {}, [], {}
    for item in every_item():
        meta = written.get((item.kind, item.key))
        seen, score = resolve(item, meta, values), analyze(item, meta, values, repeated)["score"]
        row = groups.setdefault(item.kind, {"kind": item.kind, "count": 0, "indexed": 0, "with_keyword": 0, "score": 0})
        row["count"] += 1
        row["indexed"] += seen["index"]
        row["with_keyword"] += bool(meta and meta.keyword)
        row["score"] += score
        titles[seen["title"]] = titles.get(seen["title"], 0) + 1
        weak.append({"kind": item.kind, "key": item.key, "name": item.name, "path": item.path, "score": score})
    for row in groups.values():
        row["score"] = round(row["score"] / row["count"])
    weak.sort(key=lambda r: (r["score"], r["kind"] != "page"))
    return {"kinds": list(groups.values()), "weak": weak[:8], "score": round(sum(r["score"] for r in weak) / len(weak)) if weak else 0,
            "same_title": sum(n for n in titles.values() if n > 1)}


def overview() -> dict:
    values = site()
    scores = _scores(values)
    same_title = scores.pop("same_title")
    checks = [
        (not values["seo.block_all"], "سایت برای موتورهای جستجو باز است.", "کل سایت از موتورهای جستجو پنهان است.", "seo_index"),
        (values["seo.sitemap"], "نقشهٔ سایت فعال است.", "نقشهٔ سایت خاموش است.", "seo_index"),
        (values["seo.verify_google"], "کد تأیید گوگل ثبت شده است.", "کد تأیید Google Search Console ثبت نشده است.", "seo_tools"),
        (values["seo.og_image"], "تصویر پیش‌فرض اشتراک‌گذاری دارید.", "تصویر پیش‌فرض اشتراک‌گذاری انتخاب نشده است.", "seo_social"),
        (values["company.phone"] and values["company.address"], "تلفن و نشانی شرکت در دادهٔ ساختاریافته می‌آید.", "تلفن یا نشانی شرکت در تنظیمات سیستم خالی است.", "company"),
        (not same_title, "عنوان تکراری ندارید.", f"{same_title} صفحه عنوان تکراری دارند.", "titles"),
    ]
    return {
        **scores,
        "checks": [{"ok": bool(ok), "text": good if ok else bad, "tab": tab} for ok, good, bad, tab in checks],
        "redirects": Redirect.objects.filter(is_active=True).count(), "missing": MissingPage.objects.count(),
    }


# ------------------------------------------------------------------ writing
def clean_path(value):
    """Stored the way browsers send it back to us once decoded: no host, no query, no slash at the end."""
    path = unquote(value.strip()).split("?")[0].split("#")[0]
    return path.rstrip("/") or "/"


@transaction.atomic
def save_meta(item: Item, data: dict) -> Item:
    slug = data.pop("slug", None)
    meta = SeoMeta.objects.filter(kind=item.kind, key=item.key).first()
    old = snapshot(meta) if meta else None
    meta = meta or SeoMeta(kind=item.kind, key=item.key)
    for name, value in data.items():
        setattr(meta, name, value)
    meta.save()
    audit("seo.update", meta, old=old, new=snapshot(meta), summary=item.path)
    if slug is not None and item.slug is not None and slug != item.slug:
        item = change_slug(item, slug)
    return item


def change_slug(item: Item, slug) -> Item:
    """The old address keeps working: a permanent redirect is made in the same transaction."""
    model, slug = MODELS[item.kind], slugify(slug, allow_unicode=True)[:100]
    if not slug:
        raise BusinessError("نامک معتبر نیست.", fields={"slug": ["فقط حرف، عدد و خط تیره بنویسید."]})
    if model.objects.filter(slug=slug).exclude(pk=item.key).exists():
        raise BusinessError("این نامک برای مورد دیگری استفاده شده است.", fields={"slug": ["تکراری است."]})
    obj = model.objects.select_for_update().get(pk=item.key)
    obj.slug = slug
    obj.save(update_fields=["slug", "updated_at"])
    audit("seo.slug", obj, old={"slug": item.slug}, new={"slug": slug})
    fresh = find(item.kind, item.key)
    source, target = clean_path(item.path), clean_path(fresh.path)
    Redirect.objects.filter(source=target).delete()  # otherwise the two addresses would point at each other
    Redirect.objects.filter(target=source).update(target=target)
    Redirect.objects.update_or_create(source=source, defaults={"target": target, "code": Redirect.Code.MOVED, "is_active": True,
        "match": Redirect.Match.PREFIX if item.kind == "manufacturer" else Redirect.Match.EXACT})
    return fresh


def match_redirect(path):
    rows = list(Redirect.objects.filter(is_active=True).filter(Q(source=path) | Q(match=Redirect.Match.PREFIX)))
    exact = next((r for r in rows if r.source == path), None)
    under = [r for r in rows if r.match == Redirect.Match.PREFIX and path.startswith(r.source + "/")]
    return exact or max(under, key=lambda r: len(r.source), default=None)


MAX_MISSING = 2000


def record_visit(path, referrer=""):
    """Counts a used redirect, or remembers an address the site does not have."""
    path = clean_path(path)[:400]
    now = timezone.now()
    if redirect := match_redirect(path):
        Redirect.objects.filter(pk=redirect.pk).update(hits=F("hits") + 1, last_hit_at=now)
    elif not MissingPage.objects.filter(path=path).update(hits=F("hits") + 1, last_seen=now) and MissingPage.objects.count() < MAX_MISSING:
        MissingPage.objects.get_or_create(path=path, defaults={"referrer": referrer[:400]})


def sitemap() -> list[dict]:
    values, written = site(), metas()
    if values["seo.block_all"] or not values["seo.sitemap"]:
        return []
    rows = []
    for item in every_item([k for k in KINDS if k != "product"]):
        meta = written.get((item.kind, item.key))
        seen = resolve(item, meta, values)
        if seen["index"] and seen["canonical"] == item.path and (meta is None or meta.in_sitemap):
            rows.append({"path": item.path, "updated": item.updated, "images": [item.image] if item.image and values["seo.sitemap_images"] else []})
    if not values["seo.noindex_product"]:
        # Tens of thousands of rows on a public address: only the columns the sitemap needs.
        pictures = {}
        if values["seo.sitemap_images"]:
            for image in ProductImage.objects.filter(product__status=Product.Status.ACTIVE).select_related("file"):
                pictures.setdefault(image.product_id, [image.file.url])
        for pk, updated in Product.objects.filter(status=Product.Status.ACTIVE).order_by("pk").values_list("pk", "updated_at"):
            path, meta = f"/products/{pk}", written.get(("product", str(pk)))
            if meta is None or (meta.in_sitemap and not meta.noindex and (meta.canonical or path) == path):
                rows.append({"path": path, "updated": updated, "images": pictures.get(pk, [])})
    return rows

