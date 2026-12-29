from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounting.models import JournalEntryLine
from apps.checks.models import Check
from apps.finance.services import credit_summary
from apps.inventory.models import Inventory
from apps.invoices.models import Invoice
from apps.orders.models import Order

from .conftest import ok, order, pay
from .test_commerce import png


def balance(code):
    return sum((x.debit - x.credit for x in JournalEntryLine.objects.filter(account__code=code)), Decimal(0))


def approve(book, item, **body):
    return ok(book.as_(book.admin).post(f"/api/admin/orders/{item['id']}/approve/", body, format="json"))


def ship(book, pk, *steps):
    for status in steps:
        ok(book.as_(book.admin).post(f"/api/admin/orders/{pk}/advance/", {"status": status}, format="json"))


def test_partial_payments_then_full_accounting(book):
    ok(book.as_(book.admin).patch("/api/admin/settings/", {"sales.tax_rate": "10"}, format="json"))
    customer, product = book.customer(), book.product(stock=10, retailer=1000, cost=600)
    item = order(book.as_(customer), (product, 5))
    approve(book, item, shipping_cost=500)
    assert Order.objects.get().total == 6000
    pay(book, customer, item["id"], 2000, "A")
    assert Order.objects.get().payment_status == "partially_paid"
    pay(book, customer, item["id"], 4000, "B")
    assert (Order.objects.get().payment_status, Order.objects.get().status) == ("paid", "preparing")
    ship(book, item["id"], "ready", "shipped", "delivered")
    assert {c: balance(c) for c in ("1102", "1103", "1105", "4101", "2101", "4102", "5101")} == {
        "1102": 6000, "1103": 0, "1105": 3000, "4101": -5000, "2101": -500, "4102": -500, "5101": 3000}
    assert Invoice.objects.filter(document_type="receipt").count() == 2


def test_reject_and_reverse_payment(book):
    customer, product, admin = book.customer(), book.product(), book.as_(book.admin)
    item = order(book.as_(customer), (product, 2))
    approve(book, item)
    body = {"method": "bank", "amount": 1800, "order": item["id"], "bank_account": book.bank.pk, "tracking_number": "R1", "receipt": png()}
    payment = ok(book.as_(customer).post("/api/portal/payments/", body, format="multipart"), 201)
    assert payment["receipt_url"] and Order.objects.get().payment_status == "pending_verification"
    assert admin.post(f"/api/admin/payments/{payment['id']}/reject/", {}, format="json").status_code == 400
    ok(admin.post(f"/api/admin/payments/{payment['id']}/reject/", {"note": "رسید ناخوانا"}, format="json"))
    assert Order.objects.get().payment_status == "unpaid"
    paid = pay(book, customer, item["id"], 1800, "R1")
    ok(admin.post(f"/api/admin/payments/{paid['id']}/reverse/", {"note": "برگشت بانک"}, format="json"))
    assert Order.objects.get().payment_status == "unpaid" and balance("1102") == 0


def test_credit_limit_blocks_and_counts_open_orders(book):
    customer, product = book.customer(credit=5000), book.product(stock=100, retailer=1000)
    client = book.as_(customer)
    item = order(client, (product, 3), payment_method="credit")
    approve(book, item)
    assert Order.objects.get().payment_status == "credit"
    s = credit_summary(customer)
    assert (s["used_credit"], s["available_credit"], s["debt"]) == (3000, 2000, 0)
    assert order(client, (product, 3), payment_method="credit", status=400)["code"] == "credit_exceeded"
    ship(book, item["id"], "preparing", "ready", "shipped")
    s = credit_summary(customer)
    assert (s["used_credit"], s["debt"]) == (3000, 3000)
    ok(book.as_(book.admin).post("/api/admin/payments/", {"customer": customer.pk, "order": item["id"], "method": "cash", "amount": 3000}, format="json"), 201)
    pk = book.as_(book.admin).get("/api/admin/payments/").data["results"][0]["id"]
    ok(book.as_(book.admin).post(f"/api/admin/payments/{pk}/approve/", {}, format="json"))
    assert credit_summary(customer)["available_credit"] == 5000
    assert order(book.as_(book.customer("technician")), (product, 1), payment_method="credit", status=400)["code"] == "no_credit"


def test_credit_request_review(book):
    customer = book.customer(credit=1000)
    client = book.as_(customer)
    assert client.post("/api/portal/credit-requests/", {"requested_limit": 500, "reason": "x"}, format="json").status_code == 400
    item = ok(client.post("/api/portal/credit-requests/", {"requested_limit": 9000, "reason": "افزایش خرید"}, format="json"), 201)
    url = f"/api/admin/credit-requests/{item['id']}/review/"
    assert book.as_(book.staff("sales_manager")).post(url, {"approve": True}, format="json").status_code == 403
    ok(book.as_(book.staff("finance_manager")).post(url, {"approve": True, "approved_limit": 7000}, format="json"))
    assert ok(client.get("/api/portal/finance/"))["credit_limit"] == "7000"


@pytest.mark.parametrize(("steps", "status", "debt", "checks", "bank"), [
    (["approved", "deposited", "cleared"], "cleared", 0, 0, 3000), (["approved", "deposited", "bounced"], "bounced", 3000, 0, 0),
    (["approved"], "approved", 0, 3000, 0), (["rejected"], "rejected", 3000, 0, 0)])
def test_check_life_cycle(book, steps, status, debt, checks, bank):
    customer, product, admin = book.customer(credit=5000), book.product(retailer=1000), book.as_(book.staff("finance_manager"))
    item = order(book.as_(customer), (product, 3), payment_method="credit")
    approve(book, item)
    ship(book, item["id"], "preparing", "ready", "shipped")
    body = {"number": "۱۲۳", "amount": 3000, "bank": "ملت", "issuer_name": "x", "due_date": timezone.localdate() + timedelta(days=30), "customer": customer.pk, "order": item["id"]}
    check = ok(admin.post("/api/admin/checks/", body, format="json"), 201)
    assert admin.post("/api/admin/checks/", body, format="json").status_code == 409
    card = ok(book.as_(customer).get("/api/portal/dashboard/"))["checks"]
    assert (card["reviewing"], card["outstanding"], card["next"][0]["status"]) == (1, 0, "received")
    for step in steps:
        ok(admin.post(f"/api/admin/checks/{check['id']}/status/", {"status": step, "note": "دلیل", "bank_account": book.bank.pk}, format="json"))
    s = credit_summary(customer)
    assert (Check.objects.get().status, s["debt"], balance("1104"), balance("1102")) == (status, debt, checks, bank)
    assert s["used_credit"] == (0 if status == "cleared" else 3000)
    assert len(ok(book.as_(customer).get("/api/portal/checks/"))["results"]) == 1
    card = ok(book.as_(customer).get("/api/portal/dashboard/"))["checks"]
    assert (card["reviewing"], card["outstanding"], card["bounced"]) == (0, int(status in Check.OUTSTANDING), int(status == "bounced"))


def test_return_and_credit_note(book):
    customer, product, admin = book.customer(), book.product(stock=10, retailer=1000, cost=600), book.as_(book.staff("finance_manager"))
    item = order(book.as_(customer), (product, 4))
    approve(book, item)
    pay(book, customer, item["id"], 4000, "X1")
    ship(book, item["id"], "ready", "shipped", "delivered")
    invoice = Invoice.objects.get(document_type="sales")
    line = invoice.items.get().order_item_id
    url = f"/api/admin/invoices/{invoice.pk}"
    assert admin.post(f"{url}/return/", {"items": [{"order_item": line, "quantity": 5}], "note": "x"}, format="json").status_code == 400
    ok(admin.post(f"{url}/return/", {"items": [{"order_item": line, "quantity": 1}], "note": "معیوب"}, format="json"), 201)
    assert Inventory.objects.get().physical == 7 and balance("5101") == 1800
    ok(admin.post(f"{url}/credit-note/", {"amount": 500, "note": "تخفیف"}, format="json"), 201)
    assert admin.post(f"{url}/credit-note/", {"amount": 999999, "note": "تخفیف"}, format="json").status_code == 400
    assert credit_summary(customer)["balance"] == -1500 and Order.objects.get().paid_amount == 2500
    refund = {"direction": "out", "customer": customer.pk, "method": "cash", "amount": 1500}
    paid = ok(admin.post("/api/admin/payments/", refund, format="json"), 201)
    ok(admin.post(f"/api/admin/payments/{paid['id']}/approve/", {}, format="json"))
    assert credit_summary(customer)["balance"] == 0


def test_cancel_paid_order_leaves_money_as_credit(book):
    customer, product, admin = book.customer(), book.product(), book.as_(book.admin)
    item = order(book.as_(customer), (product, 2))
    approve(book, item)
    pay(book, customer, item["id"], 1800, "C1")
    ok(admin.post(f"/api/admin/orders/{item['id']}/cancel/", {"note": "انصراف"}, format="json"))
    assert Order.objects.get().payment_status == "refunded" and Inventory.objects.get().reserved == 0
    assert credit_summary(customer)["balance"] == -1800
    second = order(book.as_(customer), (product, 2))
    approve(book, second)
    payment = ok(admin.get("/api/admin/payments/"))["results"][0]
    assert payment["unallocated"] == "1800"
    ok(admin.post(f"/api/admin/payments/{payment['id']}/allocate/", {"order": second["id"], "amount": 1800}, format="json"))
    assert Order.objects.get(pk=second["id"]).status == "preparing"


def test_bank_transactions_expenses_and_journal(book):
    admin, customer = book.as_(book.staff("finance_manager")), book.customer()
    base = {"amount": 7000, "transaction_date": timezone.localdate(), "bank_account": book.bank.pk}
    tx = ok(admin.post("/api/admin/bank-transactions/", base | {"transaction_type": "deposit", "tracking_number": "9", "customer": customer.pk}, format="json"), 201)
    ok(admin.post(f"/api/admin/bank-transactions/{tx['id']}/verify/", {}, format="json"))
    assert credit_summary(customer)["balance"] == -7000 and balance("1102") == 7000
    expense = [a for a in ok(admin.get("/api/admin/chart-of-accounts/?page_size=100"))["results"] if a["code"] == "5201"][0]
    out = ok(admin.post("/api/admin/payments/", {"direction": "out", "counter_account": expense["id"], "method": "bank", "bank_account": book.bank.pk,
                                                 "tracking_number": "55", "amount": 1000, "counterparty": "برق"}, format="json"), 201)
    ok(admin.post(f"/api/admin/payments/{out['id']}/approve/", {}, format="json"))
    assert balance("5201") == 1000 and balance("1102") == 6000
    lines = [{"account": "1101", "debit": 100}, {"account": "3101", "credit": 90}]
    body = {"date": timezone.localdate(), "description": "سرمایه", "lines": lines}
    assert ok(admin.post("/api/admin/journal/", body, format="json"), 400)["code"] == "unbalanced"
    lines[1]["credit"] = 100
    entry = ok(admin.post("/api/admin/journal/", body, format="json"), 201)
    ok(admin.post(f"/api/admin/journal/{entry['id']}/reverse/", {"reason": "اشتباه"}, format="json"), 201)
    assert admin.post(f"/api/admin/journal/{entry['id']}/reverse/", {"reason": "اشتباه"}, format="json").status_code == 400
    assert balance("1101") == 0
    accounts = ok(admin.get("/api/admin/chart-of-accounts/?page_size=100"))["results"]
    assert sum(Decimal(a["debit"]) for a in accounts) == sum(Decimal(a["credit"]) for a in accounts) > 0


def test_closed_period_accepts_nothing(book):
    admin, customer = book.as_(book.admin), book.customer()
    body = {"date": timezone.localdate(), "description": "x", "lines": [{"account": "1101", "debit": 5}, {"account": "1103", "credit": 5, "customer": customer.pk}]}
    ok(admin.post("/api/admin/journal/", body, format="json"), 201)
    period = ok(admin.get("/api/admin/periods/"))["results"][0]
    ok(admin.post(f"/api/admin/periods/{period['id']}/close/"))
    assert ok(admin.post("/api/admin/journal/", body, format="json"), 400)["code"] == "period_closed"
    ok(admin.post(f"/api/admin/periods/{period['id']}/reopen/"))
    ok(admin.post("/api/admin/journal/", body, format="json"), 201)


def test_opening_balance_and_statement(book):
    customer, admin = book.customer(), book.as_(book.admin)
    account = customer.account.pk
    ok(admin.post(f"/api/admin/accounts/{account}/opening-balance/", {"amount": 2500}, format="json"))
    assert admin.post(f"/api/admin/accounts/{account}/opening-balance/", {"amount": 1}, format="json").status_code == 400
    rows = ok(book.as_(customer).get("/api/portal/transactions/"))["results"]
    assert rows[0]["debit"] == "2500" and rows[0]["balance_after"] == "2500"
    assert ok(admin.get(f"/api/admin/accounts/{account}/transactions/"))["count"] == 1


def test_documents_pdf_and_share_link(book):
    from rest_framework.test import APIClient

    customer, product, admin = book.customer(), book.product(), book.as_(book.admin)
    item = order(book.as_(customer), (product, 1))
    approve(book, item)
    pay(book, customer, item["id"], 900, "P")
    invoice = ok(admin.post("/api/admin/invoices/", {"order": item["id"]}, format="json"), 201)
    assert admin.post("/api/admin/invoices/", {"order": item["id"]}, format="json").status_code == 409
    for path in (f"/api/admin/invoices/{invoice['id']}/pdf/", f"/api/portal/invoices/{invoice['id']}/pdf/"):
        client = admin if "admin" in path else book.as_(customer)
        assert client.get(path).content[:5] == b"%PDF-"
    assert book.as_(book.customer()).get(f"/api/portal/invoices/{invoice['id']}/pdf/").status_code == 404
    token = Invoice.objects.get(pk=invoice["id"]).share_token
    anonymous = APIClient()
    assert anonymous.get(f"/api/public/documents/{token}/").status_code == 404  # not shared yet
    ok(admin.post(f"/api/admin/invoices/{invoice['id']}/share/", {"days": 1}, format="json"))
    ok(anonymous.get(f"/api/public/documents/{token}/"))
    assert anonymous.get(f"/api/public/documents/{token}/pdf/").content[:5] == b"%PDF-"
    Invoice.objects.filter(pk=invoice["id"]).update(share_expires_at=timezone.now() - timedelta(minutes=1))
    assert anonymous.get(f"/api/public/documents/{token}/").status_code == 404
