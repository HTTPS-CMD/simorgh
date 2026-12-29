"""The ten mandatory acceptance scenarios of the specification, in the same order."""
import threading

import pytest
from django.db import DatabaseError, close_old_connections, connection, transaction

from apps.accounting.models import JournalEntry, JournalEntryLine
from apps.audit_logs.models import AuditLog
from apps.common.exceptions import ConflictError
from apps.finance.models import FinancialTransaction
from apps.integrations.adapters.mock import MockAdapter
from apps.integrations.models import IntegrationDocumentReference, IntegrationJob
from apps.integrations.services import get_config, process_job, retry_job, update_config
from apps.inventory.models import Inventory, StockMovement
from apps.invoices.models import Invoice
from apps.orders.models import Order
from apps.orders.services import approve_order, place_order
from apps.payments.models import Payment
from apps.payments.services import approve_payment

from .conftest import World, ok, order, pay


def test_01_unapproved_customer_cannot_order(world):
    product, customer = world.product(), world.customer(approve=False)
    client = world.as_(customer)
    body = {"items": [{"product": product.pk, "quantity": 1}]}
    assert client.post("/api/portal/orders/", body, format="json").status_code == 403
    for path in ("portal/products/", "portal/finance/", "portal/dashboard/", "portal/cart/"):
        assert client.get(f"/api/{path}").status_code == 403, path
    assert not Order.objects.exists()


def _flat(data):
    return str(data)


@pytest.mark.parametrize(("mine", "price", "other"), [("retailer", "777000", "888000"), ("technician", "888000", "777000")])
def test_02_03_customer_never_sees_the_other_price(world, mine, price, other):
    product = world.product(base=999000, retailer=777000, technician=888000)
    client = world.as_(world.customer(mine))
    created = order(client, (product, 1))
    pages = [ok(client.get("/api/portal/products/")), ok(client.get(f"/api/portal/products/{product.pk}/")), created,
             ok(client.post("/api/portal/quote/", {"items": [{"code": product.sku, "quantity": 1}]}, format="json"))]
    for page in pages:
        assert price in _flat(page)
        assert other not in _flat(page) and "999000" not in _flat(page)
    for path in ("public/products/", f"public/products/{product.pk}/"):
        text = _flat(ok(client.get(f"/api/{path}")))
        assert not any(p in text for p in (price, other, "999000"))


def test_04_sales_employee_cannot_approve_payment(book):
    customer, product = book.customer(), book.product()
    created = order(book.as_(customer), (product, 1))
    ok(book.as_(book.admin).post(f"/api/admin/orders/{created['id']}/approve/", {}, format="json"))
    payment = ok(book.as_(customer).post("/api/portal/payments/", {
        "method": "card", "amount": 900, "order": created["id"], "bank_account": book.bank.pk, "tracking_number": "T1"}, format="json"), 201)
    for role in ("sales_employee", "sales_manager", "finance_employee"):
        assert book.as_(book.staff(role)).post(f"/api/admin/payments/{payment['id']}/approve/", {}, format="json").status_code == 403
    assert Payment.objects.get().status == "pending"
    ok(book.as_(book.staff("finance_manager")).post(f"/api/admin/payments/{payment['id']}/approve/", {}, format="json"))


def test_05_finance_manager_cannot_change_stock(world):
    product = world.product(stock=5)
    client = world.as_(world.staff("finance_manager"))
    body = {"product": product.pk, "warehouse": world.warehouse.pk, "quantity": 3, "new_quantity": 3, "reason": "x", "description": "x"}
    for path in ("receive", "issue", "adjust"):
        assert client.post(f"/api/admin/inventory/{path}/", body, format="json").status_code == 403
    assert Inventory.objects.get().physical == 5


@pytest.mark.django_db(transaction=True)
def test_06_concurrent_approvals_never_oversell():
    world = World()
    product = world.product(stock=5)
    orders = [place_order(c, [{"product": product.pk, "quantity": 2}], user=c.user) for c in [world.customer() for _ in range(6)]]
    barrier, results = threading.Barrier(len(orders)), []

    def run(order_id):
        close_old_connections()
        try:
            barrier.wait(10)
            approve_order(order_id, user=world.admin)
            results.append("ok")
        except ConflictError as exc:
            results.append(exc.error_code)
        except Exception as exc:  # a deadlock or a constraint error is a failure of the design
            results.append(repr(exc))
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(o.pk,)) for o in orders]
    [t.start() for t in threads]
    [t.join(30) for t in threads]
    assert sorted(results) == ["insufficient_stock"] * 4 + ["ok"] * 2
    row = Inventory.objects.get()
    assert (row.physical, row.reserved) == (5, 4)
    assert Order.objects.filter(status="awaiting_payment").count() == 2


def test_07_duplicate_payment_is_posted_once(book):
    customer, product = book.customer(), book.product()
    client = book.as_(customer)
    created = order(client, (product, 2))
    ok(book.as_(book.admin).post(f"/api/admin/orders/{created['id']}/approve/", {}, format="json"))
    body = {"method": "card", "amount": 1800, "order": created["id"], "bank_account": book.bank.pk, "tracking_number": "TRK-1"}
    first = ok(client.post("/api/portal/payments/", body, format="json", HTTP_IDEMPOTENCY_KEY="k1"), 201)
    again = ok(client.post("/api/portal/payments/", body, format="json", HTTP_IDEMPOTENCY_KEY="k1"), 201)
    assert first["id"] == again["id"]
    assert client.post("/api/portal/payments/", body, format="json", HTTP_IDEMPOTENCY_KEY="k2").status_code == 409
    approve_payment(first["id"], user=book.admin)
    with pytest.raises(ConflictError):
        approve_payment(first["id"], user=book.admin)
    assert JournalEntry.objects.filter(entry_type="payment_in").count() == 1
    customer.account.refresh_from_db()
    assert customer.account.total_credit == 1800


def test_08_resend_to_parsian_does_not_duplicate(world, django_capture_on_commit_callbacks):
    MockAdapter.reset(fail="timeout_after")
    update_config(user=world.admin, is_enabled=True, adapter="mock")
    product = world.product(parsian_code="P1")
    item = place_order(world.customer(), [{"product": product.pk, "quantity": 1}], user=world.admin)
    with django_capture_on_commit_callbacks(execute=True):
        approve_order(item.pk, user=world.admin)
    job = IntegrationJob.objects.get()
    assert job.status == "pending" and job.retry_count == 1  # Parsian stored it, but the answer was lost
    MockAdapter.save(MockAdapter.state() | {"fail": None})
    for _ in range(3):
        process_job(job.pk)
    job.refresh_from_db()
    assert job.status == "done"
    IntegrationJob.objects.update(status="failed")
    with django_capture_on_commit_callbacks(execute=True):
        retry_job(job.pk, world.admin)
    assert len(MockAdapter.state()["documents"]) == 1
    assert IntegrationDocumentReference.objects.count() == 1
    item.refresh_from_db()
    assert item.parsian_sync_status == "synced"


def test_09_everything_works_with_parsian_off(book):
    assert get_config().is_enabled is False
    customer, product = book.customer(), book.product(stock=10)
    created = order(book.as_(customer), (product, 3))
    staff = book.as_(book.admin)
    ok(staff.post(f"/api/admin/orders/{created['id']}/approve/", {}, format="json"))
    pay(book, customer, created["id"], 2700, "A1")
    for status in ("ready", "shipped", "delivered"):
        ok(staff.post(f"/api/admin/orders/{created['id']}/advance/", {"status": status, "receiver_name": "گیرنده"}, format="json"))
    item = Order.objects.get()
    assert (item.status, item.payment_status, item.parsian_sync_status) == ("delivered", "paid", "not_required")
    assert (Inventory.objects.get().physical, Inventory.objects.get().reserved) == (7, 0)
    assert Invoice.objects.filter(document_type="sales").count() == 1
    assert not IntegrationJob.objects.exists()


def test_10_history_cannot_be_changed_or_deleted(book):
    test_09_everything_works_with_parsian_off(book)
    for model in (StockMovement, FinancialTransaction, JournalEntry, JournalEntryLine, AuditLog, Invoice):
        table, pk = model._meta.db_table, model.objects.order_by("-pk").values_list("pk", flat=True)[0]
        column = {"accounting_journalentry": "description", "invoices_invoice": "note", "audit_logs_auditlog": "summary",
                  "finance_financialtransaction": "description", "inventory_stockmovement": "description", "accounting_journalentryline": "description"}[table]
        for sql in (f"DELETE FROM {table} WHERE id = {pk}", f"UPDATE {table} SET {column} = 'x' WHERE id = {pk}"):
            with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(sql)
    admin = book.as_(book.admin)
    for path in ("stock-movements", "journal", "audit-logs", "payments", "invoices", "ledger"):
        pk = ok(admin.get(f"/api/admin/{path}/"))["results"][0]["id"]
        assert admin.delete(f"/api/admin/{path}/{pk}/").status_code in (403, 405), path
