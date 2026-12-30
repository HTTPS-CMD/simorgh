from datetime import timedelta
from decimal import Decimal
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from openpyxl import Workbook, load_workbook
from PIL import Image

from apps.common.exceptions import BusinessError
from apps.customers.models import CustomerProfile, Province
from apps.inventory.models import Inventory, StockMovement
from apps.inventory.services import adjust, issue, receive
from apps.orders.models import Order
from apps.products.models import Product

from .conftest import PASSWORD, ok, order


def png():
    out = BytesIO()
    Image.new("RGB", (20, 20), "navy").save(out, "PNG")
    return SimpleUploadedFile("photo.png", out.getvalue(), "image/png")


def register(client, **extra):
    body = {"mobile": "۰۹۱۲۳۴۵۶۷۸۹", "full_name": "رضا نمونه", "password": PASSWORD, "business_name": "تعمیرگاه نمونه",
            "activity_type": "مکانیک", "national_id": "0499370899", "province": Province.objects.first().pk, "city": "قم", "address": "خیابان ۱"} | extra
    return client.post("/api/public/register/", body, format="json")


def test_registration_review_and_activation(world):
    from rest_framework.test import APIClient

    client = APIClient()
    ok(register(client), 201)
    assert ok(client.get("/api/portal/registration/"))["status"] == "pending"
    document = ok(client.post("/api/portal/registration/documents/", {"kind": "license", "file": png()}, format="multipart"), 201)
    assert register(APIClient()).status_code == 400  # duplicate mobile
    assert register(APIClient(), mobile="09120009999", national_id="1234567890").status_code == 400
    manager, seller = world.as_(world.staff("sales_manager")), world.as_(world.staff("sales_employee"))
    row = ok(manager.get("/api/admin/registrations/?status=pending"))["results"][0]
    url = f"/api/admin/registrations/{row['id']}/status/"
    assert seller.post(url, {"status": "approved"}, format="json").status_code == 403
    assert manager.post(url, {"status": "approved"}, format="json").status_code == 400  # type is required
    ok(manager.post(url, {"status": "under_review"}, format="json"))
    done = ok(manager.post(url, {"status": "approved", "customer_type": "cash"}, format="json"))
    assert [h["to_status"] for h in done["history"]] == ["pending", "under_review", "approved"]
    assert CustomerProfile.objects.get().status == "active"
    ok(client.get("/api/portal/products/"))
    # identity papers: owner and reviewers only
    ok(client.get(document["url"]))
    ok(manager.get(document["url"]))
    assert APIClient().get(document["url"]).status_code == 401
    assert seller.get(document["url"]).status_code == 404
    assert world.as_(world.customer()).get(document["url"]).status_code == 404
    ok(manager.post(url, {"status": "suspended", "note": "بدهی"}, format="json"))
    assert client.get("/api/portal/products/").status_code in (401, 403)


def test_upload_rejects_disguised_files(world):
    client = world.as_(world.customer(approve=False))
    fake = SimpleUploadedFile("a.png", b"<script>alert(1)</script>", "image/png")
    assert client.post("/api/portal/registration/documents/", {"kind": "license", "file": fake}, format="multipart").status_code == 400


def test_product_crud_and_search(world):
    admin = world.as_(world.admin)
    maker = ok(admin.post("/api/admin/manufacturers/", {"name": "ایران‌خودرو"}, format="json"), 201)
    car = ok(admin.post("/api/admin/vehicles/", {"manufacturer": maker["id"], "name": "پژو ۲۰۶", "year_from": 2001, "year_to": 2020}, format="json"), 201)
    body = {"name": "لنت ترمز جلو", "sku": "BR-100", "brand": world.brand.pk, "category": world.category.pk, "part_type": "دیسکی",
            "barcodes": ["6260001"], "vehicles": [car["id"]], "prices": {"base": "1000", "credit": "800", "cash": "900"}}
    product = ok(admin.post("/api/admin/products/", body, format="json"), 201)
    receive(Product.objects.get(), world.warehouse, 5, user=world.admin)
    client = world.as_(world.customer())
    for term in ("لنت", "br-100", "۶۲۶۰۰۰۱", "برند آزمون", "ترمز", "دیسکی", "پژو 206", "لنت 206"):
        assert ok(client.get("/api/portal/products/", {"search": term}))["count"] == 1, term
    assert ok(client.get("/api/portal/products/", {"search": "فیلتر"}))["count"] == 0
    assert ok(client.get("/api/portal/products/", {"vehicle": car["id"], "brand": world.brand.pk}))["count"] == 1
    assert admin.post("/api/admin/products/", body, format="json").status_code == 400
    ok(admin.patch(f"/api/admin/products/{product['id']}/", {"status": "inactive"}, format="json"))
    assert ok(client.get("/api/portal/products/"))["count"] == 0
    finance = world.as_(world.staff("finance_manager"))
    assert finance.patch(f"/api/admin/products/{product['id']}/", {"name": "x"}, format="json").status_code == 403
    assert finance.put(f"/api/admin/products/{product['id']}/prices/", {"base": 1}, format="json").status_code == 403


def workbook(*rows):
    book = Workbook()
    for row in rows:
        book.active.append(row)
    out = BytesIO()
    book.save(out)
    return SimpleUploadedFile("p.xlsx", out.getvalue())


def test_excel_import_preview_then_commit_and_export(world):
    admin, existing = world.as_(world.admin), world.product()
    upload = workbook(["کد محصول", "نام محصول", "برند", "دسته‌بندی", "قیمت پایه (ریال)"],
                      ["N-1", "کالای تازه", "برند آزمون", "ترمز", "۱۲۰۰۰"], [existing.sku, "نام جدید", "برند آزمون", "ترمز", 5000],
                      ["N-1", "تکراری", "برند آزمون", "ترمز", 1], ["N-2", "بد", "ناشناس", "ترمز", "abc"])
    preview = ok(admin.post("/api/admin/products/import/preview/", {"file": upload}, format="multipart"), 201)
    assert preview["summary"] == {"total": 4, "create": 1, "update": 1, "error": 2}
    assert Product.objects.count() == 1
    ok(admin.post(f"/api/admin/products/import/{preview['id']}/commit/"))
    assert admin.post(f"/api/admin/products/import/{preview['id']}/commit/").status_code == 400
    existing.refresh_from_db()
    assert existing.name == "نام جدید" and Product.objects.count() == 2
    response = admin.get("/api/admin/products/export/")
    sheet = load_workbook(BytesIO(b"".join(response.streaming_content) if response.streaming else response.content)).active
    assert sheet.max_row == 3


def test_price_priority_volume_and_campaign(world):
    admin = world.as_(world.admin)
    credit, cash, product = world.customer(), world.customer("cash"), world.product(stock=100, base=100000, credit=80000, cash=90000)
    quoted = lambda c, q: ok(world.as_(c).post("/api/portal/quote/", {"items": [{"product": product.pk, "quantity": q}]}, format="json"))  # noqa: E731
    now = timezone.now()
    ok(admin.post("/api/admin/campaigns/", {
        "title": "حجمی", "starts_at": now - timedelta(days=1), "ends_at": now + timedelta(days=1), "audience": "credit", "scope": "products",
        "products": [product.pk], "rules": [{"kind": "percent", "value": 10, "min_quantity": 5}, {"kind": "percent", "value": 20, "min_quantity": 10}]}, format="json"), 201)
    assert [quoted(credit, q)["total"] for q in (1, 5, 10)] == ["80000", "360000", "640000"]
    assert quoted(cash, 10)["total"] == "900000"
    assert len(ok(world.as_(credit).get("/api/portal/campaigns/"))) == 1 and ok(world.as_(cash).get("/api/portal/campaigns/")) == []
    ok(admin.post("/api/admin/customer-prices/", {"product": product.pk, "customer": credit.pk, "amount": 70000}, format="json"), 201)
    assert quoted(credit, 1)["total"] == "70000"
    ok(admin.patch("/api/admin/settings/", {"sales.tax_rate": "10"}, format="json"))
    assert quoted(credit, 1)["tax"] == "7000"


def test_price_snapshot_survives_price_change(world):
    product, customer = world.product(credit=900), world.customer()
    created = order(world.as_(customer), (product, 2))
    ok(world.as_(world.admin).put(f"/api/admin/products/{product.pk}/prices/", {"credit": 5000, "reason": "تورم"}, format="json"))
    item = ok(world.as_(customer).get(f"/api/portal/orders/{created['id']}/"))
    assert item["total"] == "1800" and item["items"][0]["unit_price"] == "900"


def test_cart_to_order_and_idempotency(world):
    product, customer = world.product(stock=10, min_order_quantity=2), world.customer()
    client = world.as_(customer)
    assert client.put("/api/portal/cart/", {"product": product.pk, "quantity": 1}, format="json").status_code == 400
    assert client.put("/api/portal/cart/", {"product": product.pk, "quantity": 11}, format="json").status_code == 409
    assert ok(client.put("/api/portal/cart/", {"product": product.pk, "quantity": 4}, format="json"))["total"] == "3600"
    first = ok(client.post("/api/portal/orders/", {}, format="json", HTTP_IDEMPOTENCY_KEY="c1"), 201)
    again = ok(client.post("/api/portal/orders/", {}, format="json", HTTP_IDEMPOTENCY_KEY="c1"), 201)
    assert first["id"] == again["id"] and Order.objects.count() == 1
    assert ok(client.get("/api/portal/cart/"))["lines"] == []


def test_draft_submit_and_cancel(world):
    product, customer = world.product(), world.customer()
    client = world.as_(customer)
    draft = order(client, (product, 1), draft=True)
    assert draft["status"] == "draft"
    assert ok(client.post(f"/api/portal/orders/{draft['id']}/submit/"))["status"] == "pending_review"
    assert ok(client.post(f"/api/portal/orders/{draft['id']}/cancel/", {}, format="json"))["status"] == "cancelled"


def test_workflow_rejects_invalid_steps(world):
    product, customer, sales = world.product(), world.customer(), world.as_(world.staff("sales_employee"))
    item = order(world.as_(customer), (product, 2))
    url = f"/api/admin/orders/{item['id']}"
    assert sales.post(f"{url}/advance/", {"status": "shipped"}, format="json").status_code == 400
    assert sales.post(f"{url}/reject/", {}, format="json").status_code == 400
    ok(sales.post(f"{url}/approve/", {"shipping_cost": 200}, format="json"))
    assert sales.post(f"{url}/approve/", {}, format="json").status_code == 409
    assert sales.post(f"{url}/advance/", {"status": "preparing"}, format="json").status_code == 400  # unpaid
    assert sales.post(f"{url}/cancel/", {"note": "x"}, format="json").status_code == 403
    assert world.as_(customer).post(f"/api/portal/orders/{item['id']}/cancel/", {}, format="json").status_code == 400
    assert Order.objects.get().total == 2000
    rejected = order(world.as_(customer), (product, 1))
    assert ok(sales.post(f"/api/admin/orders/{rejected['id']}/reject/", {"note": "تمام شد"}, format="json"))["reject_reason"] == "تمام شد"
    ok(sales.post(f"{url}/notes/", {"text": "محرمانه داخلی"}, format="json"), 201)
    assert "محرمانه داخلی" not in str(ok(world.as_(customer).get(f"/api/portal/orders/{item['id']}/")))


def test_change_requests_move_reservation_and_total(book):
    product, second, customer = book.product(stock=10), book.product(stock=10), book.customer(credit=100000)
    client, admin = book.as_(customer), book.as_(book.admin)
    item = order(client, (product, 4), payment_method="credit")
    ok(admin.post(f"/api/admin/orders/{item['id']}/approve/", {}, format="json"))
    reserved = lambda p: Inventory.objects.get(product=p).reserved  # noqa: E731

    def change(kind, approve=True, **body):
        r = ok(client.post(f"/api/portal/orders/{item['id']}/change-requests/", {"kind": kind, **body}, format="json"), 201)
        pk = [c for c in r["change_requests"] if c["status"] == "pending"][0]["id"]
        return ok(admin.post(f"/api/admin/change-requests/{pk}/review/", {"approve": approve, "response": "پاسخ"}, format="json"))

    change("change_quantity", items=[{"product": product.pk, "quantity": 7}])
    assert reserved(product) == 7
    change("change_quantity", items=[{"product": product.pk, "quantity": 2}])
    assert reserved(product) == 2
    change("add_item", items=[{"product": second.pk, "quantity": 3}])
    assert reserved(second) == 3 and Order.objects.get().total == 5 * 900
    change("remove_item", items=[{"product": product.pk}])
    assert reserved(product) == 0 and Order.objects.get().total == 2700
    change("cancel", approve=False, reason="منصرف شدم")
    assert Order.objects.get().status == "approved"
    change("cancel", reason="منصرف شدم")
    assert Order.objects.get().status == "cancelled" and reserved(second) == 0
    assert "edited" in [h["event"] for h in ok(client.get(f"/api/portal/orders/{item['id']}/"))["history"]]


def test_inventory_movements_cost_and_limits(book):
    product = book.product(stock=0)
    receive(product, book.warehouse, 10, user=book.admin, unit_cost=100)
    receive(product, book.warehouse, 10, user=book.admin, unit_cost=200)
    row = Inventory.objects.get()
    assert row.average_cost == 150
    issue(product, book.warehouse, 5, user=book.admin, description="ضایعات")
    adjust(product, book.warehouse, 12, user=book.admin, reason="انبارگردانی")
    with pytest.raises(BusinessError):
        issue(product, book.warehouse, 50, user=book.admin, description="x")
    assert list(StockMovement.objects.order_by("id").values_list("quantity", "physical_after")) == [(10, 10), (10, 20), (-5, 15), (-3, 12)]
    admin = book.as_(book.admin)
    ok(admin.patch(f"/api/admin/inventory/{row.pk}/", {"safety_stock": 4, "low_stock_threshold": 20}, format="json"))
    client = book.as_(book.customer())
    assert ok(client.get(f"/api/portal/products/{product.pk}/"))["available_quantity"] == 8
    assert order(client, (product, 9), status=409)["code"] == "insufficient_stock"
    assert ok(admin.get("/api/admin/reports/stock-low/"))["rows"][0]["available"] == 8


def test_average_cost_is_exact_decimal(world):
    product = world.product(stock=0)
    receive(product, world.warehouse, 3, user=world.admin, unit_cost=100)
    receive(product, world.warehouse, 1, user=world.admin, unit_cost=Decimal(33))
    assert Inventory.objects.get().average_cost == Decimal("83.25")


def test_applicant_never_chooses_the_type(world):
    from rest_framework.test import APIClient

    ok(register(APIClient(), requested_type="credit", customer_type="credit"), 201)
    assert CustomerProfile.objects.get().customer_type == ""


def test_staff_decides_cash_or_credit(book):
    from .conftest import order

    admin, sales = book.as_(book.admin), book.as_(book.staff("sales_manager"))
    product, a, b = book.product(stock=50, credit=1000, cash=900), book.customer(approve=False), book.customer(approve=False)
    url = "/api/admin/registrations/{}/status/"
    # The limit can be set on approval, but only with the credit permission, and never for a cash customer.
    body = {"status": "approved", "customer_type": "credit", "credit_limit": 5000}
    assert sales.post(url.format(a.registration.pk), body, format="json").status_code == 403
    ok(admin.post(url.format(a.registration.pk), body, format="json"))
    ok(sales.post(url.format(b.registration.pk), {"status": "approved", "customer_type": "cash"}, format="json"))
    a.refresh_from_db(), b.refresh_from_db()
    a.account.refresh_from_db()
    assert a.account.credit_limit == 5000
    account = f"/api/admin/accounts/{b.account.pk}/credit-limit/"
    assert admin.post(account, {"credit_limit": 1000, "reason": "آزمون"}, format="json").status_code == 400
    assert order(book.as_(b), (product, 1), payment_method="credit", status=400)["code"] == "no_credit"
    # An open credit order keeps the customer on credit until it is settled.
    placed = order(book.as_(a), (product, 1), payment_method="credit")
    refused = admin.patch(f"/api/admin/customers/{a.pk}/", {"customer_type": "cash"}, format="json")
    assert refused.status_code == 400 and refused.data["code"] == "credit_in_use"
    ok(admin.post(f"/api/admin/orders/{placed['id']}/reject/", {"note": "آزمون"}, format="json"))
    assert ok(admin.patch(f"/api/admin/customers/{a.pk}/", {"customer_type": "cash"}, format="json"))["customer_type"] == "cash"
    a.account.refresh_from_db()
    assert a.account.credit_limit == 0
    assert book.as_(type(a).objects.get(pk=a.pk)).get("/api/portal/finance/").status_code == 403
    assert order(book.as_(a), (product, 1))["total"] == "900"


def test_blocking_a_customer_closes_the_panel(world):
    customer, admin = world.customer(), world.as_(world.admin)
    client, url = world.as_(customer), f"/api/admin/customers/{customer.pk}/"
    assert admin.patch(url, {"status": "suspended"}, format="json").status_code == 400  # needs a reason
    assert ok(admin.patch(url, {"status": "suspended", "reason": "بدهی"}, format="json"))["status"] == "suspended"
    assert client.get("/api/portal/products/").status_code in (401, 403)
    assert ok(admin.patch(url, {"status": "active"}, format="json"))["status"] == "active"


def test_supplier_price_list_creates_brands_and_marks_supply(world):
    from apps.brands.models import Brand
    from apps.vehicles.models import VehicleManufacturer, VehicleModel

    admin, maker = world.as_(world.admin), VehicleManufacturer.objects.create(name="ایران‌خودرو", slug="ik")
    car = VehicleModel.objects.create(manufacturer=maker, name="پژو ۲۰۶", slug="206", keywords="206")
    pars = VehicleModel.objects.create(manufacturer=maker, name="پژو پارس", slug="pars", keywords="پارس")
    head = ["کد کالا", "نام کالا", "قیمت فروش", "واحد", "تعداد در بسته", "موجودی", "مشخصه فنی", "برند", "گروه بندی سبد محصول"]
    rows = [[101, "سنسور دور 206 کروز", 4515000, "عدد", "(ضریب10عددی)", "موجود", "-", "برند CROUSEکروز", "برقی"],
            [102, "لنت ترمز پراید لنت پارس", 1, "دست", None, "ناموجود", "44", "برند لنت پارس", "تعلیق /ترمز/فرمان"]]
    send = lambda *r, **extra: admin.post("/api/admin/products/import/preview/", {"file": workbook(head, *r), **extra}, format="multipart")  # noqa: E731
    assert ok(send(*rows), 201)["summary"]["error"] == 2  # unknown brands are not created unless asked
    batch = ok(send(*rows, create_missing="true"), 201)
    assert batch["summary"]["create"] == 2 and batch["summary"]["new_brands"] == ["لنت پارس", "کروز"]
    assert not Brand.objects.filter(name="کروز").exists()
    ok(admin.post(f"/api/admin/products/import/{batch['id']}/commit/"))
    sensor, pad = Product.objects.get(sku="101"), Product.objects.get(sku="102")
    assert (sensor.brand.name, sensor.supply, sensor.pack_info, sensor.technical_code, sensor.category.name) == ("کروز", "available", "ضریب10عددی", "", "برقی")
    assert list(sensor.vehicles.all()) == [car] and pars not in pad.vehicles.all()
    assert sensor.prices.get().amount == 45150000 and not pad.prices.exists() and pad.supply == "unavailable"
    assert sensor.brand.price_list_at and sensor.price_history.count() == 1

    # A renamed brand is still found, a changed price is recorded and a price that is gone is removed.
    Brand.objects.filter(name="کروز").update(name="کروز (CROUSE)")
    again = ok(send([101, "سنسور دور 206 کروز", 5000000, "عدد", "", "ناموجود", "", "برند CROUSEکروز", "برقی"], create_missing="true"), 201)
    assert again["summary"]["update"] == 1 and again["summary"]["new_brands"] == []
    ok(admin.post(f"/api/admin/products/import/{again['id']}/commit/"))
    sensor.refresh_from_db()
    assert sensor.supply == "unavailable" and sensor.price_history.first().old_amount == 45150000 and sensor.prices.get().amount == 50000000

    # The unit is Toman unless said otherwise, and committing does not convert again.
    rial = ok(send([101, "سنسور دور 206 کروز", 6000000, "عدد", "", "موجود", "", "برند CROUSEکروز", "برقی"], unit="rial"), 201)
    ok(admin.post(f"/api/admin/products/import/{rial['id']}/commit/"))
    assert sensor.prices.get().amount == 6000000


def test_single_brand_list_needs_a_brand_and_never_overrides_counted_stock(world):
    admin, counted = world.as_(world.admin), world.product(stock=7)
    head, row = ["کد کالا", "نام کالا", "قیمت فروش", "موجودی", "گروه بندی سبد محصول"], [counted.sku, "کالا", 2000, "ناموجود", "برقی"]
    send = lambda **extra: admin.post("/api/admin/products/import/preview/", {"file": workbook(head, row), "create_missing": "true", **extra}, format="multipart")  # noqa: E731
    assert "brand" in send().json()["fields"]
    batch = ok(send(brand=world.brand.pk), 201)
    ok(admin.post(f"/api/admin/products/import/{batch['id']}/commit/"))
    counted.refresh_from_db()
    assert counted.supply == "stock" and counted.prices.get(tier="base").amount == 20000


def test_listed_goods_are_sold_without_touching_the_warehouse(world):
    customer, admin = world.customer("cash"), world.as_(world.admin)
    listed, gone = world.product(stock=0, supply="available"), world.product(stock=0, supply="unavailable")
    shop = world.as_(customer)
    assert {p["id"] for p in ok(shop.get("/api/portal/products/?in_stock=true"))["results"]} == {listed.pk}
    ok(shop.put("/api/portal/cart/", {"product": listed.pk, "quantity": 500}, format="json"))
    assert shop.put("/api/portal/cart/", {"product": gone.pk, "quantity": 1}, format="json").status_code == 409
    order = ok(shop.post("/api/portal/orders/", {"items": [{"product": listed.pk, "quantity": 3}]}, format="json"), 201)
    ok(admin.post(f"/api/admin/orders/{order['id']}/approve/", {}, format="json"))
    assert not listed.movements.exists()


def test_customer_price_list_export_has_only_their_price(world):
    product = world.product(base=1000, credit=900, cash=950)
    response = world.as_(world.customer("cash")).get(f"/api/portal/products/export/?brand={product.brand_id}")
    rows = list(load_workbook(BytesIO(response.content)).active.iter_rows(values_only=True))
    assert len(rows) == 2 and 950 in rows[1] and 900 not in rows[1] and 1000 not in rows[1]
