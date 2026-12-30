"""Banners, announcements, SEO and the cache button."""
from datetime import timedelta

import pytest
import responses
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit_logs.models import AuditLog
from apps.common.colors import brand_colors
from apps.content.models import Banner, Notice
from apps.seo.models import MissingPage, Redirect, SeoMeta
from apps.vehicles.models import VehicleManufacturer, VehicleModel

from .conftest import ok

ITEM = "/api/admin/seo/item/"


def home():
    return ok(APIClient().get("/api/public/home/"))


def meta(kind, key):
    return ok(APIClient().get("/api/public/seo/meta/", {"kind": kind, "key": key}))


def test_home_shows_only_live_content(world):
    admin, now = world.as_(world.admin), timezone.now()
    for title, extra in {"زنده": {}, "خاموش": {"is_active": False}, "آینده": {"starts_at": now + timedelta(days=1)}, "گذشته": {"ends_at": now - timedelta(days=1)},
                         "کارت": {"position": "promo"}}.items():
        assert admin.post("/api/admin/banners/", {"title": title, "link": "/catalog", **extra}).status_code == 201
    assert admin.post("/api/admin/notices/", {"text": "ارسال رایگان نیست"}).status_code == 201
    data = home()
    assert [b["title"] for b in data["hero"]] == ["زنده"] and [b["title"] for b in data["promo"]] == ["کارت"]
    assert data["notices"][0]["text"] == "ارسال رایگان نیست" and "is_active" not in data["hero"][0]


@pytest.mark.parametrize("body", [{"link": "javascript:alert(1)"}, {"link": "//evil.example"}, {"image_only": True},
                                  {"starts_at": "2026-05-02T00:00:00Z", "ends_at": "2026-05-01T00:00:00Z"}])
def test_bad_banner_is_refused(world, body):
    assert world.as_(world.admin).post("/api/admin/banners/", {"title": "بنر", **body}).status_code == 400
    assert not Banner.objects.exists()


def test_first_content_is_added_once(world):
    call_command("load_home_content", verbosity=0)
    counts = Banner.objects.count(), Notice.objects.count()
    call_command("load_home_content", verbosity=0)
    assert counts == (6, 3) == (Banner.objects.count(), Notice.objects.count())


def test_settings_stay_with_their_permission(world):
    editor = world.as_(world.staff_with("content.manage"))
    ok(editor.patch("/api/admin/home-settings/", {"home.slide_seconds": 9}))
    assert home()["slide_seconds"] == 9
    assert editor.patch("/api/admin/home-settings/", {"home.slide_seconds": 1}).status_code == 400
    assert editor.patch("/api/admin/home-settings/", {"sales.tax_rate": "50"}).status_code == 400
    assert editor.get("/api/admin/seo/").status_code == 403
    assert world.as_(world.admin).patch("/api/admin/settings/", {"seo.block_all": True}).status_code == 400


def test_cache_button(world):
    admin = world.as_(world.admin)
    ok(admin.post("/api/admin/cache/clear/", {"auto": True}))
    assert not AuditLog.objects.filter(action="cache.clear").exists()
    ok(admin.post("/api/admin/cache/clear/"))
    assert AuditLog.objects.filter(action="cache.clear", user=world.admin).count() == 1
    assert world.as_(world.staff_with("orders.view")).post("/api/admin/cache/clear/").status_code == 403


def test_templates_and_overrides(world):
    admin, product = world.as_(world.admin), world.product()
    assert meta("product", product.pk)["title"] == f"{product.name} ({product.sku}) | ایرانیان پارت سیمرغ"
    ok(admin.patch("/api/admin/seo/settings/", {"seo.separator": "dash", "seo.title_product": "خرید %title% %sep% %brand%"}))
    assert meta("product", product.pk)["title"] == f"خرید {product.name} - برند آزمون"
    ok(admin.put(f"{ITEM}?kind=product&key={product.pk}", {"title": "عنوان دستی %sep% %sitename%", "noindex": True, "canonical": "/products/1"}))
    seen = meta("product", product.pk)
    assert seen["title"] == "عنوان دستی - ایرانیان پارت سیمرغ" and seen["index"] is False and seen["canonical"] == "/products/1"
    assert admin.put(f"{ITEM}?kind=product&key={product.pk}", {"canonical": "http://x.example"}).status_code == 400
    assert APIClient().get("/api/public/seo/meta/", {"kind": "product", "key": "999999"}).status_code == 404


def test_score_follows_the_keyword_and_draft_is_not_saved(world):
    admin, product = world.as_(world.admin), world.product()
    url = f"{ITEM}?kind=product&key={product.pk}"
    before = ok(admin.get(url))
    draft = ok(admin.post(url, {"keyword": product.name}))
    assert draft["score"] > before["score"] and before["score"] <= 50
    assert any(c["group"] == "keyword" and c["state"] == "good" and "عنوان" in c["text"] for c in draft["checks"])
    assert not SeoMeta.objects.exists()
    ok(admin.put(url, {"keyword": product.name}))
    ok(admin.put(f"{ITEM}?kind=page&key=/about", {"keyword": product.name}))
    assert any("صفحهٔ دیگری" in c["text"] for c in ok(admin.get(url))["checks"])


def test_lists_and_overview(world):
    admin, product = world.as_(world.admin), world.product()
    ok(admin.put(f"{ITEM}?kind=product&key={product.pk}", {"keyword": "لنت", "noindex": True}))
    for kind in ("page", "product", "category", "brand", "manufacturer", "vehicle"):
        ok(admin.get("/api/admin/seo/items/", {"kind": kind}))
    listed = lambda **q: ok(admin.get("/api/admin/seo/items/", {"kind": "product", **q}))["count"]  # noqa: E731
    assert (listed(), listed(state="noindex"), listed(state="no_keyword"), listed(search="نیست‌چنین")) == (1, 1, 0, 0)
    data = ok(admin.get("/api/admin/seo/"))
    assert next(k for k in data["kinds"] if k["kind"] == "product") | {"score": 0} == {"kind": "product", "count": 1, "indexed": 0, "with_keyword": 1, "score": 0}


def test_sitemap_leaves_hidden_pages_out(world):
    admin, product = world.as_(world.admin), world.product()
    paths = lambda: [r["path"] for r in ok(APIClient().get("/api/public/seo/sitemap/"))]  # noqa: E731
    assert f"/products/{product.pk}" in paths() and "/" in paths()
    ok(admin.put(f"{ITEM}?kind=product&key={product.pk}", {"in_sitemap": False}))
    ok(admin.put(f"{ITEM}?kind=page&key=/about", {"noindex": True}))
    assert f"/products/{product.pk}" not in paths() and "/about" not in paths()
    ok(admin.patch("/api/admin/seo/settings/", {"seo.block_all": True}))
    assert paths() == [] and meta("page", "/")["index"] is False


def test_new_slug_keeps_the_old_address(world):
    admin = world.as_(world.admin)
    maker = VehicleManufacturer.objects.create(name="سازنده", slug="old")
    car = VehicleModel.objects.create(manufacturer=maker, name="مدل", slug="car")
    assert ok(admin.put(f"{ITEM}?kind=manufacturer&key={maker.pk}", {"slug": "New Name"}))["path"] == "/catalog/new-name"
    assert ok(admin.put(f"{ITEM}?kind=vehicle&key={car.pk}", {"slug": "car-2"}))["slug"] == "car-2"
    rows = {r["source"]: r for r in ok(APIClient().get("/api/public/seo/redirects/"))}
    assert rows["/catalog/old"]["target"] == "/catalog/new-name" and rows["/catalog/old"]["match"] == "prefix"
    assert rows["/catalog/new-name/car"]["target"] == "/catalog/new-name/car-2"
    ok(admin.put(f"{ITEM}?kind=manufacturer&key={maker.pk}", {"slug": "old"}))  # back again: no loop
    assert not Redirect.objects.filter(source="/catalog/old").exists() and Redirect.objects.get(source="/catalog/new-name").target == "/catalog/old"
    VehicleManufacturer.objects.create(name="دیگر", slug="taken")
    assert admin.put(f"{ITEM}?kind=manufacturer&key={maker.pk}", {"slug": "taken"}).status_code == 400


def test_redirects_and_missing_pages(world):
    admin, site = world.as_(world.admin), APIClient()
    visit = lambda path: site.post("/api/public/seo/redirects/", {"path": path}).status_code  # noqa: E731
    assert visit("/old/") == visit("/old?x=1") == 204
    assert MissingPage.objects.get().path == "/old" and MissingPage.objects.get().hits == 2
    assert admin.post("/api/admin/seo/redirects/", {"source": "/old/", "target": "/catalog"}).status_code == 201
    assert not MissingPage.objects.exists()
    visit("/old")
    assert Redirect.objects.get().hits == 1 and not MissingPage.objects.exists()
    for bad in ({"source": "/old", "target": "/x"}, {"source": "/", "target": "/x"}, {"source": "/admin/x", "target": "/x"}, {"source": "/a", "target": "/a/"},
                {"source": "/a", "target": "javascript:1"}, {"source": "/a"}):
        assert admin.post("/api/admin/seo/redirects/", bad).status_code == 400, bad
    assert admin.post("/api/admin/seo/redirects/", {"source": "/gone", "code": 410}).status_code == 201


def test_tool_settings_are_cleaned(world):
    admin = world.as_(world.admin)
    ok(admin.patch("/api/admin/seo/settings/", {"seo.verify_google": '<meta name="google-site-verification" content="abc_DEF-1" />'}))
    assert ok(APIClient().get("/api/public/seo/"))["verify"]["google"] == "abc_DEF-1"
    for key, value in {"seo.ga4": "G-1');alert(1)//", "seo.robots_extra": "<script>", "seo.profiles": "javascript:1", "seo.verify_bing": "a b"}.items():
        assert admin.patch("/api/admin/seo/settings/", {key: value}).status_code == 400, key


@responses.activate
def test_indexnow(world, settings):
    admin, call = world.as_(world.admin), "/api/admin/seo/indexnow/"
    assert admin.post(call).status_code == 400  # not on a local address
    settings.PUBLIC_BASE_URL = "https://parts.example"
    assert admin.post(call).status_code == 400  # makes the key first
    responses.post("https://api.indexnow.org/indexnow", status=202)
    assert ok(admin.post(call))["count"] >= 7
    assert b"https://parts.example/catalog" in responses.calls[0].request.body


def test_theme_colours(world):
    admin, public = world.as_(world.admin), lambda: ok(APIClient().get("/api/public/theme/"))
    assert public() == {}
    ok(admin.patch("/api/admin/theme/", {"theme.brand": "FFE000", "theme.accent": "#F70", "theme.footer": ""}))
    assert public() == {"brand": "#ffe000", "accent": "#ff7700"}
    # The value ends up in a style sheet and in printed documents.
    for bad in ("red", "#12", "#ffffff;}body{display:none", "#ffffff\n", 5, None):
        assert admin.patch("/api/admin/theme/", {"theme.brand": bad}).status_code == (200 if bad == "#ffffff\n" else 400)
    assert admin.patch("/api/admin/theme/", {"sales.tax_rate": "50"}).status_code == 400
    ok(admin.patch("/api/admin/theme/", {"theme.brand": "#ffe000"}))
    brand = brand_colors()
    assert brand.main == (255, 224, 0) and brand.on == (17, 17, 17) and brand.text != brand.main
    ok(admin.patch("/api/admin/theme/", {"theme.brand": "", "theme.accent": ""}))
    assert public() == {} and brand_colors().main == (2, 12, 121)


def test_the_frontend_server_is_not_limited_as_one_visitor(settings):
    from rest_framework.test import APIRequestFactory

    from apps.common.throttling import PersonRateThrottle, VisitorRateThrottle

    settings.TRUST_INTERNAL_REQUESTS = True
    for kind in (VisitorRateThrottle, PersonRateThrottle):
        seen = {}
        for name, headers in (("frontend", {}), ("visitor", {"HTTP_X_FORWARDED_FOR": "203.0.113.9"})):
            request = APIRequestFactory().get("/", **headers)
            request.user = None
            throttle = kind()
            throttle.scope, throttle.rate, throttle.num_requests, throttle.duration = f"check-{kind.__name__}", "2/min", 2, 60
            seen[name] = [throttle.allow_request(request, None) for _ in range(3)]
        assert seen == {"frontend": [True] * 3, "visitor": [True, True, False]}
