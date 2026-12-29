import pytest
import requests
import responses

from apps.audit_logs.models import AuditLog
from apps.integrations.adapters.mock import MockAdapter
from apps.integrations.models import Discrepancy, IntegrationJob
from apps.integrations.services import process_job, sync_inventory, update_config
from apps.inventory.models import Inventory, StockMovement
from apps.notifications.models import SmsMessage
from apps.notifications.services import deliver
from apps.reports.registry import REPORTS
from apps.system_settings.models import SystemSetting
from apps.system_settings.services import update_settings

from .conftest import ok, order
from .test_scenarios import test_09_everything_works_with_parsian_off as full_sale

KAVENEGAR = "https://api.kavenegar.com/v1/secret-key-1/sms/send.json"


def test_every_report_in_all_formats(book):
    full_sale(book)
    admin = book.as_(book.admin)
    listed = ok(admin.get("/api/admin/reports/"))
    assert {r["key"] for r in listed} == set(REPORTS)
    for key in REPORTS:
        data = ok(admin.get(f"/api/admin/reports/{key}/"))
        for row in data["rows"]:
            assert {c["key"] for c in data["columns"]} <= set(row), key
        assert admin.get(f"/api/admin/reports/{key}/?output=pdf").content[:5] == b"%PDF-", key
        assert admin.get(f"/api/admin/reports/{key}/?output=xlsx").status_code == 200, key
    assert ok(admin.get("/api/admin/reports/sales-daily/"))["summary"][0]["value"] == "2700"
    assert ok(admin.get("/api/admin/reports/sales-by-technician/"))["rows"] == []
    assert ok(admin.get("/api/admin/reports/customer-balances/"))["summary"][0]["value"] == "0"
    team = ok(admin.get("/api/admin/reports/sales-team/"))["rows"][0]
    assert (team["reviewed"], team["approved"]) == (1, 1)
    assert admin.get("/api/admin/reports/sales-daily/?start=bad").status_code == 400


def test_report_permission_per_group(world):
    client = world.as_(world.staff("finance_manager"))
    ok(client.get("/api/admin/reports/receipts/"))
    assert client.get("/api/admin/reports/sales-daily/").status_code == 403


@pytest.mark.parametrize(("role", "blocks"), [
    ("super_admin", {"orders", "sales", "registrations", "finance", "inventory", "integration"}),
    ("sales_employee", {"orders", "inventory"}), ("finance_manager", {"orders", "finance"})])
def test_dashboard_matches_permissions(world, role, blocks):
    assert set(ok(world.as_(world.staff(role)).get("/api/admin/dashboard/"))) == blocks


def test_exports_and_lists_work_everywhere(book):
    full_sale(book)
    admin = book.as_(book.admin)
    from config.urls import admin as router

    for prefix, viewset, _ in router.registry:
        assert admin.get(f"/api/admin/{prefix}/").status_code == 200, prefix
        for field in getattr(viewset, "ordering_fields", None) or []:
            assert admin.get(f"/api/admin/{prefix}/?ordering=-{field}").status_code == 200, (prefix, field)
        assert admin.get(f"/api/admin/{prefix}/?search=الف").status_code == 200, prefix
        if getattr(viewset, "export_columns", None):
            assert admin.get(f"/api/admin/{prefix}/export/").status_code == 200, prefix


def test_sms_goes_to_kavenegar_and_hides_the_key(world, django_capture_on_commit_callbacks):
    update_settings({"sms.enabled": True, "sms.api_key": "secret-key-1", "sms.sender": "1000"})
    assert "secret-key-1" not in str(SystemSetting.objects.values()) + str(AuditLog.objects.values())
    assert "secret-key-1" not in str(ok(world.as_(world.admin).get("/api/admin/settings/")))
    with responses.RequestsMock() as mocked:
        mocked.post(KAVENEGAR, json={"return": {"status": 200, "message": "تایید شد"}, "entries": [{"messageid": 77}]})
        with django_capture_on_commit_callbacks(execute=True):
            world.customer(approve=False)
        assert "receptor=0913" in mocked.calls[0].request.body
    sent = SmsMessage.objects.get()
    assert (sent.status, sent.provider_message_id) == ("sent", "77")


@pytest.mark.parametrize(("reply", "status"), [
    ({"json": {"return": {"status": 418, "message": "اعتبار کافی نیست"}}, "status": 418}, "failed"),
    ({"json": {"return": {"status": 409, "message": "بعدا"}}, "status": 409}, "pending"),
    ({"body": requests.ConnectionError("https://api.kavenegar.com/v1/secret-key-1/")}, "pending"),
    ({"body": requests.ReadTimeout()}, "failed")])
def test_sms_failures(world, reply, status):
    update_settings({"sms.enabled": True, "sms.api_key": "secret-key-1"})
    message = SmsMessage.objects.create(user=world.admin, mobile="09120000000", event="order_submitted", text="x")
    with responses.RequestsMock() as mocked:
        mocked.post(KAVENEGAR, **reply)
        deliver(message.pk)
    message.refresh_from_db()
    assert message.status == status and "secret-key-1" not in message.error
    assert deliver(message.pk) is None or status == "pending"


def test_password_reset_code(world, django_capture_on_commit_callbacks):
    from rest_framework.test import APIClient

    user, client = world.staff("sales_employee"), APIClient()
    assert client.post("/api/auth/password-reset/", {"mobile": "09990000000"}, format="json").status_code == 202
    assert not SmsMessage.objects.exists()
    client.post("/api/auth/password-reset/", {"mobile": user.mobile}, format="json")
    code = SmsMessage.objects.get().text.split(": ")[1][:6]
    body = {"mobile": user.mobile, "code": code, "new_password": "Another-pass-77"}
    assert client.post("/api/auth/password-reset/confirm/", body | {"code": "000000" if code != "000000" else "111111"}, format="json").status_code == 400
    ok(client.post("/api/auth/password-reset/confirm/", body, format="json"))
    assert client.post("/api/auth/password-reset/confirm/", body, format="json").status_code == 400
    deliver(SmsMessage.objects.get().pk)
    assert code not in SmsMessage.objects.get().text


# ---------------------------------------------------------------- Parsian
def test_unconfigured_adapter_is_honest(world):
    update_config(user=world.admin, is_enabled=True, adapter="unconfigured")
    health = ok(world.as_(world.admin).post("/api/admin/integration/health/"))
    assert health["ok"] is False
    assert sync_inventory(trigger="manual").success is False
    status = ok(world.as_(world.admin).get("/api/admin/integration/"))
    assert status["has_real_adapter"] is False


def test_mock_is_not_available_in_production(world, settings):
    settings.PARSIAN_ALLOW_MOCK = False
    r = world.as_(world.admin).patch("/api/admin/integration/", {"adapter": "mock"}, format="json")
    assert r.status_code == 400


def test_inventory_sync_reports_and_applies(book):
    update_config(user=book.admin, is_enabled=True, adapter="mock")
    a, b = book.product(stock=10, parsian_code="A"), book.product(stock=5, parsian_code="B")
    MockAdapter.reset(products=[{"code": "A", "name": "a", "quantity": 8}, {"code": "Z", "name": "z", "quantity": 1}])
    assert sync_inventory(trigger="manual").success
    assert set(Discrepancy.objects.filter(is_open=True).values_list("kind", flat=True)) == {"quantity", "missing_local", "missing_remote"}
    assert Inventory.objects.get(product=a).physical == 10
    update_config(user=book.admin, apply_inventory=True)
    sync_inventory(trigger="manual")
    assert Inventory.objects.get(product=a).physical == 8 and Inventory.objects.get(product=b).physical == 5
    assert StockMovement.objects.filter(movement_type="sync").count() == 1
    MockAdapter.reset(products=[])
    assert sync_inventory(trigger="manual").success is False
    assert Inventory.objects.get(product=a).physical == 8


def test_failures_backlog_and_resend(world, django_capture_on_commit_callbacks):
    admin, product, customer = world.as_(world.admin), world.product(parsian_code="A"), world.customer()
    MockAdapter.reset(fail="down")
    first = order(world.as_(customer), (product, 1))
    ok(admin.post(f"/api/admin/orders/{first['id']}/approve/", {}, format="json"))
    assert not IntegrationJob.objects.exists()
    ok(admin.patch("/api/admin/integration/", {"is_enabled": True, "adapter": "mock", "max_retries": 2}, format="json"))
    with django_capture_on_commit_callbacks(execute=True):
        assert ok(admin.post("/api/admin/integration/backlog/"))["queued"] == 1
    job = IntegrationJob.objects.get()
    process_job(job.pk)
    job.refresh_from_db()
    assert (job.status, job.retry_count) == ("failed", 2)
    assert ok(admin.get(f"/api/admin/orders/{first['id']}/"))["parsian_sync_status"] == "failed"
    MockAdapter.reset()
    with django_capture_on_commit_callbacks(execute=True):
        ok(admin.post(f"/api/admin/integration/jobs/{job.pk}/retry/"))
    job.refresh_from_db()
    assert job.status == "done" and MockAdapter.state()["calls"] == 1
    assert world.as_(world.staff("sales_manager")).post(f"/api/admin/integration/jobs/{job.pk}/retry/").status_code == 403


def test_openapi_schema_builds(world):
    r = world.as_(world.admin).get("/api/schema/?format=json")
    assert r.status_code == 200 and len(r.data["paths"]) > 100
