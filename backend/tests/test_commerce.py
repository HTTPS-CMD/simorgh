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
    body = {"mobile": "۰۹۱۲۳۴۵۶۷۸۹", "full_name": "رضا نمونه", "password": PASSWORD, "requested_type": "technician", "business_name": "تعمیرگاه نمونه",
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
    done = ok(manager.post(url, {"status": "approved", "customer_type": "technician"}, format="json"))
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
            "barcodes": ["6260001"], "vehicles": [car["id"]], "prices": {"base": "1000", "retailer": "800", "technician": "900"}}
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
    retailer, technician, product = world.customer(), world.customer("technician"), world.product(stock=100, base=100000, retailer=80000, technician=90000)
    quoted = lambda c, q: ok(world.as_(c).post("/api/portal/quote/", {"items": [{"product": product.pk, "quantity": q}]}, format="json"))  # noqa: E731
    now = timezone.now()
    ok(admin.post("/api/admin/campaigns/", {
        "title": "حجمی", "starts_at": now - timedelta(days=1), "ends_at": now + timedelta(days=1), "audience": "retailer", "scope": "products",
        "products": [product.pk], "rules": [{"kind": "percent", "value": 10, "min_quantity": 5}, {"kind": "percent", "value": 20, "min_quantity": 10}]}, format="json"), 201)
    assert [quoted(retailer, q)["total"] for q in (1, 5, 10)] == ["80000", "360000", "640000"]
    assert quoted(technician, 10)["total"] == "900000"
    assert len(ok(world.as_(retailer).get("/api/portal/campaigns/"))) == 1 and ok(world.as_(technician).get("/api/portal/campaigns/")) == []
    ok(admin.post("/api/admin/customer-prices/", {"product": product.pk, "customer": retailer.pk, "amount": 70000}, format="json"), 201)
    assert quoted(retailer, 1)["total"] == "70000"
    ok(admin.patch("/api/admin/settings/", {"sales.tax_rate": "10"}, format="json"))
    assert quoted(retailer, 1)["tax"] == "7000"


def test_price_snapshot_survives_price_change(world):
    product, customer = world.product(retailer=900), world.customer()
    created = order(world.as_(customer), (product, 2))
    ok(world.as_(world.admin).put(f"/api/admin/products/{product.pk}/prices/", {"retailer": 5000, "reason": "تورم"}, format="json"))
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
