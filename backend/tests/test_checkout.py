"""Card-to-card and PayStar, from the admin settings to the books. PayStar's answers are simulated with `responses`."""
import hashlib
import hmac
import json
import re
from datetime import timedelta
from decimal import Decimal

import pytest
import requests
import responses
from django.utils import timezone
from rest_framework.test import APIClient

from apps.checkout import paystar, services
from apps.checkout.banking import clean_iban, detect_bank, is_valid_card, is_valid_iban, mask_card
from apps.checkout.models import PaymentCard, PaymentMethod, PaymentTransaction
from apps.checkout.money import same_amount, to_gateway
from apps.finance.services import credit_summary
from apps.orders.models import Order
from apps.payments.models import BankTransaction, Payment

from .conftest import ok, order
from .test_commerce import png

IRAN, ABROAD = "https://core.paystar.ir/api/pardakht", "https://core.paystar.click/api/pardakht"
KEY, GATEWAY, CALLBACK = "sign-key-1234567890", "gateway-abcdef", "https://shop.example.ir/api/public/pay/paystar/callback/"
NUMBER, IBAN = "6037991199500590", "IR062960000000100324200001"
AMOUNT = 1_800_000


def hashed(text):
    return hmac.new(KEY.encode(), text.encode(), hashlib.sha512).hexdigest()


class Shop:
    def __init__(self, world):
        self.w, self.customer = world, world.customer()
        self.admin, self.client = world.as_(world.admin), world.as_(self.customer)

    def order(self, total=AMOUNT, approve=True):
        item = order(self.client, (self.w.product(credit=total), 1))
        if approve:
            ok(self.admin.post(f"/api/admin/orders/{item['id']}/approve/", {}, format="json"))
        return item["id"]

    def enable_paystar(self, location="iran", **extra):
        return ok(self.admin.patch("/api/admin/payment-methods/paystar/", {
            "gateway_id": GATEWAY, "sign_key": KEY, "bank_account": self.w.bank.pk, "server_location": location, "is_enabled": True} | extra, format="json"))

    def card(self, **extra):
        return ok(self.admin.post("/api/admin/payment-cards/", {"number": NUMBER, "holder_name": "شرکت آزمون", "bank_account": self.w.bank.pk} | extra, format="json"), 201)

    def enable_card(self):
        self.card()
        return ok(self.admin.patch("/api/admin/payment-methods/card_to_card/", {"is_enabled": True}, format="json"))

    def start(self, pk, method="paystar", status=201):
        return ok(self.client.post(f"/api/portal/pay/{pk}/start/", {"method": method}, format="json"), status)

    def result(self, public_id):
        return ok(self.client.get(f"/api/portal/pay/transactions/{public_id}/"))


class Gateway:
    """Answers like PayStar and remembers what it was asked."""

    def __init__(self, mock, base=IRAN):
        self.calls, self.state, self.verify_reply = [], "INIT", None
        for path in ("create", "verify", "inquiry"):
            mock.add_callback(responses.POST, f"{base}/{path}", callback=getattr(self, path))

    def _body(self, request, path):
        assert request.headers["Authorization"] == f"Bearer {GATEWAY}"
        body = json.loads(request.body)
        self.calls.append((path, body))
        return body

    def count(self, path):
        return sum(1 for p, _ in self.calls if p == path)

    def create(self, request):
        b = self._body(request, "create")
        if b["sign"] != hashed(f"{b['amount']}#{b['order_id']}#{b['callback']}"):
            return 200, {}, json.dumps({"status": -7, "message": "badData", "data": []})
        self.order_id, self.amount, self.ref = b["order_id"], b["amount"], f"REF{len(self.calls)}{b['order_id'][-6:]}"
        return 200, {}, json.dumps({"status": 1, "message": "Ok", "data": {"token": "tok&1", "ref_num": self.ref, "order_id": b["order_id"], "payment_amount": b["amount"]}})

    def verify(self, request):
        b = self._body(request, "verify")
        if self.verify_reply:
            return self.verify_reply(b)
        if b["sign"] != hashed(f"{b['amount']}#{b['ref_num']}#6037****0590#0012345"):
            return 200, {}, json.dumps({"status": -7, "message": "badData", "data": []})
        self.state = "SUCCEED"
        return 200, {}, json.dumps({"status": 1, "message": "Ok", "data": {"price": b["amount"], "ref_num": b["ref_num"], "card_number": "6037****0590"}})

    def inquiry(self, request):
        self._body(request, "inquiry")
        return 200, {}, json.dumps({"status": 1, "message": "Ok", "data": {
            "ref_num": self.ref, "status": self.state, "payment_amount": self.amount, "order_id": self.order_id,
            "tracking_code": "0012345" if self.state == "SUCCEED" else None, "card_number": "6037****0590" if self.state == "SUCCEED" else None}})

    def back(self, client=None, **changes):
        form = {"status": "1", "order_id": self.order_id, "ref_num": self.ref, "transaction_id": "T1", "card_number": "6037****0590", "tracking_code": "0012345"} | changes
        return (client or APIClient(enforce_csrf_checks=True)).post("/api/public/pay/paystar/callback/", {k: v for k, v in form.items() if v is not None}, format="multipart")


@pytest.fixture
def shop(book):
    return Shop(book)


@pytest.fixture
def mock():
    with responses.RequestsMock(assert_all_requests_are_fired=False) as m:
        yield m


# ---------------------------------------------------------- small pieces
def test_signature_is_hmac_sha512_hex():
    expected = hmac.new(b"key", b"100000#45245#https://example.com/callback", hashlib.sha512).hexdigest()
    assert paystar.sign("key", 100000, "45245", "https://example.com/callback") == expected == expected.lower() and len(expected) == 128


def test_amounts_stay_in_rial():
    assert to_gateway(Decimal("180000")) == 180000 and isinstance(to_gateway(Decimal("180000")), int)
    assert to_gateway(Decimal("180000"), "IRT") == 18000
    for bad in (0, -5, Decimal("1.5")):
        with pytest.raises(ValueError):
            to_gateway(bad)
    with pytest.raises(ValueError):
        to_gateway(Decimal("180005"), "IRT")
    assert same_amount(180000, Decimal(180000)) and same_amount(180000.0, 180000) and same_amount("180000", 180000)
    assert not any(same_amount(x, 180000) for x in (None, True, "abc", 180001, 18000))


def test_card_and_iban_checks():
    assert is_valid_card(NUMBER) and is_valid_card("۶۰۳۷-۹۹۱۱ ۹۹۵۰ ۰۵۹۰")
    assert not any(is_valid_card(x) for x in ("6037991199500591", "603799119950059", "0000000000000000", "", None))
    assert is_valid_iban(IBAN) and is_valid_iban(IBAN[2:]) and clean_iban("06 2960 0000 0010 0324 2000 01") == IBAN
    assert not is_valid_iban("IR062960000000100324200002") and not is_valid_iban("IR06")
    assert detect_bank(NUMBER) == "melli" and detect_bank("6104331111111111") == "mellat" and detect_bank("1234567890123456") == "other"
    assert mask_card(NUMBER) == "603799******0590" and mask_card("6037****0590") == "6037****0590"


def test_only_published_paystar_hosts(settings):
    assert paystar.base_url("iran") == IRAN and paystar.base_url("abroad") == ABROAD
    for url in ("http://core.paystar.ir/api/pardakht", "https://core.paystar.ir.evil.com/x", "", "http://localhost:9"):
        settings.PAYSTAR_BASE_URLS = {"iran": url}
        with pytest.raises(paystar.PaystarError):
            paystar.base_url("iran")


# --------------------------------------------------------------- settings
def test_secrets_are_encrypted_and_never_shown(shop):
    data = shop.enable_paystar()
    assert data["callback_url"] == CALLBACK and data["gateway_id_hint"] == "••••cdef" and data["has_sign_key"]
    everything = json.dumps(ok(shop.admin.get("/api/admin/payment-methods/")), default=str) + json.dumps(ok(shop.admin.get("/api/admin/audit-logs/")), default=str)
    assert KEY not in everything and GATEWAY not in everything
    method = PaymentMethod.objects.get(code="paystar")
    assert KEY not in method.encrypted_sign_key and method.sign_key == KEY
    ok(shop.admin.patch("/api/admin/payment-methods/paystar/", {"sign_key": "", "title": "درگاه"}, format="json"))
    assert PaymentMethod.objects.get(code="paystar").sign_key == KEY


def test_incomplete_method_cannot_be_enabled(shop, settings):
    assert shop.admin.patch("/api/admin/payment-methods/paystar/", {"is_enabled": True}, format="json").status_code == 400
    assert shop.admin.patch("/api/admin/payment-methods/card_to_card/", {"is_enabled": True}, format="json").status_code == 400
    settings.PAYSTAR_BASE_URLS = {"iran": IRAN, "abroad": ""}
    assert shop.admin.patch("/api/admin/payment-methods/paystar/", {
        "gateway_id": GATEWAY, "sign_key": KEY, "bank_account": shop.w.bank.pk, "server_location": "abroad", "is_enabled": True}, format="json").status_code == 400


def test_card_rules_and_last_card_switches_method_off(shop):
    bad = shop.admin.post("/api/admin/payment-cards/", {"number": "6037991199500591", "holder_name": "x", "bank_account": shop.w.bank.pk, "iban": "IR1"}, format="json")
    assert bad.status_code == 400 and set(bad.data["fields"]) == {"number", "iban"}
    card = shop.card(number="6037-9911-9950-0590", iban=IBAN[2:], style="custom", color="#336699")
    assert (card["bank"], card["number"], card["iban"]) == ("melli", NUMBER, IBAN)
    assert shop.admin.post("/api/admin/payment-cards/", {"number": NUMBER, "holder_name": "x", "bank_account": shop.w.bank.pk}, format="json").status_code == 400
    second = shop.card(number="6104337842001157" if is_valid_card("6104337842001157") else luhn("610433784200115"), bank="saman")
    assert second["bank"] == "saman"  # the choice of the admin wins over detection
    ok(shop.admin.post("/api/admin/payment-cards/reorder/", {"ids": [second["id"], card["id"]]}, format="json"), 204)
    assert list(PaymentCard.objects.values_list("pk", flat=True)) == [second["id"], card["id"]]
    ok(shop.admin.patch("/api/admin/payment-methods/card_to_card/", {"is_enabled": True}, format="json"))
    ok(shop.admin.delete(f"/api/admin/payment-cards/{card['id']}/"), 204)
    assert PaymentMethod.objects.get(code="card_to_card").is_enabled
    ok(shop.admin.patch(f"/api/admin/payment-cards/{second['id']}/", {"is_active": False}, format="json"))
    assert not PaymentMethod.objects.get(code="card_to_card").is_enabled


def luhn(first15):
    return next(first15 + str(d) for d in range(10) if is_valid_card(first15 + str(d)))


def test_settings_need_their_own_permission(shop):
    reviewer = shop.w.as_(shop.w.staff_with("payments.view", "payments.approve"))
    assert reviewer.get("/api/admin/payment-methods/").status_code == 403 and reviewer.get("/api/admin/transactions/").status_code == 200
    viewer = shop.w.as_(shop.w.staff_with("payments.view"))
    shop.enable_card()
    public_id = shop.start(shop.order(), "card_to_card")["transaction"]["id"]
    ok(shop.client.post(f"/api/portal/pay/transactions/{public_id}/receipt/", {"tracking_number": "1"}, format="json"))
    pk = PaymentTransaction.objects.get().pk
    assert viewer.post(f"/api/admin/transactions/{pk}/approve/", {}, format="json").status_code == 403


@pytest.mark.parametrize("problem,key", [
    (requests.ConnectTimeout(), "network"), (requests.ConnectionError("Failed to establish a new connection"), "network"),
    ((401, {"status": "unauthenticated"}), "auth"), ((403, {}), "ip"), ((200, {"status": -5, "data": []}), None), ((200, {"status": -2, "data": []}), "answer")])
def test_connection_check_names_the_problem(shop, mock, monkeypatch, problem, key):
    shop.enable_paystar()
    monkeypatch.setattr(paystar.socket, "getaddrinfo", lambda *a: [])
    if isinstance(problem, tuple):
        mock.add(responses.POST, f"{IRAN}/inquiry", status=problem[0], json=problem[1])
    else:
        mock.add(responses.POST, f"{IRAN}/inquiry", body=problem)
    data = ok(shop.admin.post("/api/admin/payment-methods/paystar/test/", {}, format="json"))
    failed = [s["key"] for s in data["steps"] if not s["ok"]]
    assert data["ok"] == (key is None) and failed == ([key] if key else [])
    assert all(c.request.url.endswith("/inquiry") for c in mock.calls) and PaymentTransaction.objects.count() == 0


def test_connection_check_reports_dns(shop, monkeypatch):
    shop.enable_paystar()

    def fail(*a):
        raise OSError("no such host")
    monkeypatch.setattr(paystar.socket, "getaddrinfo", fail)
    data = ok(shop.admin.post("/api/admin/payment-methods/paystar/test/", {}, format="json"))
    assert [s["key"] for s in data["steps"]] == ["dns"] and not data["ok"]


# ---------------------------------------------------------------- paystar
@pytest.mark.parametrize("location,base", [("iran", IRAN), ("abroad", ABROAD)])
def test_paid_through_paystar(shop, mock, location, base):
    gateway, pk = Gateway(mock, base), shop.order()
    shop.enable_paystar(location)
    page = ok(shop.client.get(f"/api/portal/pay/{pk}/"))
    assert [m["code"] for m in page["methods"]] == ["paystar"] and page["amount"] == str(AMOUNT)
    started = shop.start(pk)
    assert started["redirect_url"] == f"{base}/payment?token=tok%261"
    body = gateway.calls[0][1]
    assert body["amount"] == AMOUNT and body["callback"] == CALLBACK and re.fullmatch(r"[A-Za-z0-9]{1,50}", body["order_id"])
    # The admin moves the setting while the customer is at the bank; the running payment stays where it began.
    ok(shop.admin.patch("/api/admin/payment-methods/paystar/", {"server_location": "abroad" if location == "iran" else "iran"}, format="json"))
    answer = gateway.back()
    assert answer.status_code == 303 and answer["Location"] == f"https://shop.example.ir/portal/pay/result/{started['transaction']['id']}"
    result = shop.result(started["transaction"]["id"])
    assert (result["status"], result["tracking_code"], result["masked_card"]) == ("paid", "0012345", "6037****0590")
    saved = Order.objects.get(pk=pk)
    assert (saved.payment_status, saved.status, saved.amount_due) == ("paid", "preparing", 0)
    assert Payment.objects.get().method == "online" and BankTransaction.objects.get().amount == AMOUNT
    item = PaymentTransaction.objects.get()
    assert "tok&1" not in json.dumps(item.raw_response) and "sign" not in json.dumps(item.raw_response) and item.encrypted_token == ""


def test_repeated_callback_pays_once(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    shop.start(pk)
    for _ in range(3):
        assert gateway.back().status_code == 303
    services.settle(PaymentTransaction.objects.get().pk)
    assert gateway.count("verify") == 1 and Payment.objects.count() == 1 and Order.objects.get().paid_amount == AMOUNT
    assert shop.client.post(f"/api/portal/pay/{pk}/start/", {"method": "paystar"}, format="json").data["code"] == "already_paid"


@pytest.mark.django_db(transaction=True)
def test_simultaneous_callbacks_verify_once(world, mock):
    import threading

    from django.db import connection

    shop, gateway = Shop(world), Gateway(mock)
    shop.enable_paystar()
    shop.start(shop.order())

    def run():
        gateway.back()
        connection.close()
    threads = [threading.Thread(target=run) for _ in range(5)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert gateway.count("verify") == 1 and Payment.objects.count() == 1 and PaymentTransaction.objects.get().status == "paid"


def test_forged_or_wrong_callback_changes_nothing(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    shop.start(pk)
    client = APIClient()
    for body in ({}, {"status": "1", "order_id": gateway.order_id, "ref_num": "other"}, {"status": "1", "order_id": "x", "ref_num": gateway.ref}):
        assert client.post("/api/public/pay/paystar/callback/", body, format="multipart")["Location"].endswith("/portal/orders")
    gateway.back(card_number="1111****1111", tracking_code="999")  # right reference, invented card
    item = PaymentTransaction.objects.get()
    assert item.status == "pending" and Payment.objects.count() == 0 and Order.objects.get().payment_status == "unpaid"
    gateway.back()  # the real one still works afterwards
    assert PaymentTransaction.objects.get().status == "paid"


def test_tampered_amount_is_not_accepted(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    ok(shop.client.post(f"/api/portal/pay/{pk}/start/", {"method": "paystar", "amount": 1000}, format="json"), 201)
    assert gateway.calls[0][1]["amount"] == AMOUNT  # what the browser says about the amount is ignored
    gateway.verify_reply = lambda b: (200, {}, json.dumps({"status": 1, "data": {"price": 1000, "ref_num": b["ref_num"]}}))
    gateway.back()
    item = PaymentTransaction.objects.get()
    assert item.status == "pending" and item.needs_attention and Payment.objects.count() == 0
    assert shop.client.post(f"/api/portal/pay/{pk}/start/", {"method": "paystar"}, format="json").status_code == 409


def test_fee_added_to_the_customer_stops_before_the_bank(shop, mock):
    pk = shop.order()
    shop.enable_paystar()

    def reply(request):
        b = json.loads(request.body)
        return 200, {}, json.dumps({"status": 1, "data": {"token": "t", "ref_num": "r", "order_id": b["order_id"], "payment_amount": b["amount"] + 5000}})
    mock.add_callback(responses.POST, f"{IRAN}/create", callback=reply)
    assert shop.start(pk, status=400)["code"] == "gateway_unavailable"
    assert PaymentTransaction.objects.get().status == "failed"


def test_canceled_and_failed_payment(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    for state, status in (("CANCELED", "canceled"), ("FAILED", "failed")):
        public_id = shop.start(pk)["transaction"]["id"]
        gateway.state = state
        gateway.back(status="-98", card_number=None, tracking_code=None)
        result = shop.result(public_id)
        assert result["status"] == status and result["can_retry"]
        gateway.state = "INIT"
    assert gateway.count("verify") == 0 and Order.objects.get().payment_status == "unpaid"


def test_verify_timeout_is_resolved_by_inquiry(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    public_id = shop.start(pk)["transaction"]["id"]

    def lost(body):
        gateway.state = "SUCCEED"  # PayStar did its part, only the answer was lost
        raise requests.ReadTimeout()
    gateway.verify_reply = lost
    gateway.back()
    assert shop.result(public_id)["status"] == "pending"
    PaymentTransaction.objects.filter(status="pending").update(next_check_at=timezone.now())
    services.process_due()
    services.process_due()
    assert PaymentTransaction.objects.get().status == "paid" and Payment.objects.count() == 1 and gateway.count("verify") == 1


def test_already_verified_answer_is_checked_by_inquiry(shop, mock):
    gateway = Gateway(mock)
    shop.enable_paystar()
    shop.start(shop.order())
    gateway.state = "SUCCEED"
    gateway.verify_reply = lambda b: (200, {}, json.dumps({"status": -6, "message": "retryVerification", "data": []}))
    gateway.back()
    assert PaymentTransaction.objects.get().status == "paid"


def test_unverified_success_waits_for_staff(shop, mock):
    """Without a verify of our own a success reported by an inquiry is a mismatch, not a payment."""
    gateway = Gateway(mock)
    shop.enable_paystar()
    shop.start(shop.order())
    gateway.state = "SUCCEED"
    item = PaymentTransaction.objects.get()
    ok(shop.admin.post(f"/api/admin/transactions/{item.pk}/check/", {}, format="json"))
    item.refresh_from_db()
    assert item.status == "pending" and item.needs_attention and Payment.objects.count() == 0
    assert shop.admin.post(f"/api/admin/transactions/{item.pk}/close/", {}, format="json").status_code == 400
    assert ok(shop.admin.post(f"/api/admin/transactions/{item.pk}/close/", {"note": "در پنل پی‌استار ناموفق بود"}, format="json"))["status"] == "failed"


def test_replaced_attempt_is_never_verified(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    shop.start(pk)
    old = {"order_id": gateway.order_id, "ref_num": gateway.ref}
    shop.start(pk)
    gateway.back(**old)
    assert gateway.count("verify") == 0
    gateway.back()
    assert sorted(PaymentTransaction.objects.values_list("status", flat=True)) == ["canceled", "paid"] and Payment.objects.count() == 1


def test_order_canceled_while_at_the_bank(shop, mock):
    gateway, pk = Gateway(mock), shop.order()
    shop.enable_paystar()
    shop.start(pk)
    ok(shop.admin.post(f"/api/admin/orders/{pk}/cancel/", {"note": "آزمون"}, format="json"))
    gateway.back()
    assert gateway.count("verify") == 0 and PaymentTransaction.objects.get().status == "failed"


def test_create_failure_and_unreachable_gateway(shop, mock):
    pk = shop.order()
    shop.enable_paystar()
    mock.add(responses.POST, f"{IRAN}/create", body=requests.ConnectTimeout())
    assert shop.start(pk, status=400)["code"] == "gateway_unavailable"
    mock.replace(responses.POST, f"{IRAN}/create", status=502, body="<html>")
    shop.start(pk, status=400)
    assert set(PaymentTransaction.objects.values_list("status", flat=True)) == {"failed"}


def test_abandoned_gateway_payment_expires(shop, mock):
    Gateway(mock)
    shop.enable_paystar()
    shop.start(shop.order())
    PaymentTransaction.objects.update(next_check_at=timezone.now(), expires_at=timezone.now() - timedelta(minutes=1))
    services.process_due()
    assert PaymentTransaction.objects.get().status == "expired"


def test_verified_money_survives_a_closed_period(shop, mock, monkeypatch):
    from apps.common.exceptions import BusinessError

    gateway = Gateway(mock)
    shop.enable_paystar()
    shop.start(shop.order())

    def closed(*a, **k):
        raise BusinessError("دورهٔ مالی بسته است.")
    with monkeypatch.context() as m:
        m.setattr(services, "approve_payment", closed)
        gateway.back()
    item = PaymentTransaction.objects.get()
    assert item.status == "pending" and item.verified_at and item.needs_attention and Payment.objects.count() == 0
    PaymentTransaction.objects.update(next_check_at=timezone.now())
    services.process_due()
    item.refresh_from_db()
    assert item.status == "paid" and not item.needs_attention and gateway.count("verify") == 1


# --------------------------------------------------------- disabled, limits
def test_disabled_methods_and_limits_hold_on_the_server(shop, mock):
    Gateway(mock)
    pk = shop.order()
    page = ok(shop.client.get(f"/api/portal/pay/{pk}/"))
    assert page["methods"] == [] and page["blocked"] is None
    for method in ("paystar", "card_to_card", "nothing"):
        assert shop.start(pk, method, status=400)["code"] == "method_unavailable"
    shop.enable_paystar(min_amount=AMOUNT + 1)
    assert shop.start(pk, status=400)["code"] == "method_unavailable"
    ok(shop.admin.patch("/api/admin/payment-methods/paystar/", {"min_amount": None, "max_amount": AMOUNT - 1}, format="json"))
    assert ok(shop.client.get(f"/api/portal/pay/{pk}/"))["methods"] == []
    ok(shop.admin.patch("/api/admin/payment-methods/paystar/", {"max_amount": None}, format="json"))
    assert ok(shop.client.get(f"/api/portal/pay/{shop.order(total=50_000)}/"))["methods"] == []  # below PayStar's own minimum


def test_order_must_be_approved_and_own(shop):
    shop.enable_card()
    pk = shop.order(approve=False)
    assert ok(shop.client.get(f"/api/portal/pay/{pk}/"))["blocked"]["code"] == "not_payable"
    assert shop.start(pk, "card_to_card", status=400)["code"] == "not_payable"
    stranger = shop.w.as_(shop.w.customer())
    own = shop.order()
    public_id = shop.start(own, "card_to_card")["transaction"]["id"]
    assert stranger.get(f"/api/portal/pay/{own}/").status_code == 404
    assert stranger.get(f"/api/portal/pay/transactions/{public_id}/").status_code == 404
    assert stranger.post(f"/api/portal/pay/transactions/{public_id}/receipt/", {"tracking_number": "5"}, format="json").status_code == 404


# ------------------------------------------------------------ card to card
def test_card_payment_approved(shop):
    shop.enable_card()
    pk = shop.order()
    started = shop.start(pk, "card_to_card")
    assert started["redirect_url"] is None and started["transaction"]["card"]["number"] == NUMBER
    url = f"/api/portal/pay/transactions/{started['transaction']['id']}/receipt/"
    assert shop.client.post(url, {}, format="multipart").status_code == 400
    assert shop.client.post(url, {"tracking_number": "77", "payer_last4": "12"}, format="multipart").status_code == 400
    data = ok(shop.client.post(url, {"receipt": png(), "tracking_number": "۷۷۸۸", "payer_last4": "۱۲۳۴"}, format="multipart"))
    assert data["status"] == "awaiting_review" and Order.objects.get().payment_status == "pending_verification"
    assert shop.client.post(url, {"tracking_number": "99"}, format="multipart").status_code == 409
    assert shop.client.post(f"/api/portal/pay/{pk}/start/", {"method": "card_to_card"}, format="json").status_code == 409
    item = ok(shop.admin.get("/api/admin/transactions/"))["results"][0]
    assert item["tracking_code"] == "7788" and item["payer_last4"] == "1234"
    assert shop.w.as_(shop.w.customer()).get(item["receipt_url"]).status_code == 404 and shop.admin.get(item["receipt_url"]).status_code == 200
    done = ok(shop.admin.post(f"/api/admin/transactions/{item['id']}/approve/", {}, format="json"))
    assert done["status"] == "paid" and done["reviewed_by_name"] == shop.w.admin.full_name and done["reviewed_at"]
    assert Order.objects.get().payment_status == "paid" and credit_summary(shop.customer)["balance"] == -AMOUNT or Order.objects.get().paid_amount == AMOUNT
    assert shop.admin.post(f"/api/admin/transactions/{item['id']}/approve/", {}, format="json").status_code == 400


def test_card_payment_with_receipt_only_then_rejected(shop):
    shop.enable_card()
    pk = shop.order()
    public_id = shop.start(pk, "card_to_card")["transaction"]["id"]
    ok(shop.client.post(f"/api/portal/pay/transactions/{public_id}/receipt/", {"receipt": png()}, format="multipart"))
    item = PaymentTransaction.objects.get()
    assert shop.admin.post(f"/api/admin/transactions/{item.pk}/reject/", {}, format="json").status_code == 400
    # Rejected on the finance screen; the checkout side follows.
    ok(shop.admin.post(f"/api/admin/payments/{item.payment_id}/reject/", {"note": "رسید ناخواناست"}, format="json"))
    result = shop.result(public_id)
    assert result["status"] == "rejected" and result["message"] == "رسید ناخواناست" and result["can_retry"]
    assert ok(shop.client.get("/api/notifications/"))["results"][0]["title"]
    shop.start(pk, "card_to_card")


def test_duplicate_tracking_number_and_bad_file(shop):
    shop.enable_card()
    first, second = shop.order(), shop.order()
    one, two = (shop.start(pk, "card_to_card")["transaction"]["id"] for pk in (first, second))
    ok(shop.client.post(f"/api/portal/pay/transactions/{one}/receipt/", {"tracking_number": "5566"}, format="json"))
    url = f"/api/portal/pay/transactions/{two}/receipt/"
    assert shop.client.post(url, {"tracking_number": "5566"}, format="json").data["code"] == "duplicate_payment"
    from django.core.files.uploadedfile import SimpleUploadedFile

    fake = SimpleUploadedFile("receipt.png", b"<script>alert(1)</script>", content_type="image/png")
    assert shop.client.post(url, {"receipt": fake}, format="multipart").status_code == 400
    assert PaymentTransaction.objects.get(public_id=two).status == "pending"


def test_card_deadline(shop):
    shop.enable_card()
    pk = shop.order()
    public_id = shop.start(pk, "card_to_card")["transaction"]["id"]
    PaymentTransaction.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
    services.process_due()
    assert shop.result(public_id)["status"] == "expired" and shop.result(public_id)["can_retry"]
    shop.start(pk, "card_to_card")


def test_card_reaches_the_order_only_through_checkout(shop):
    pk = shop.order()
    body = {"method": "card", "amount": AMOUNT, "order": pk, "bank_account": shop.w.bank.pk, "tracking_number": "1"}
    assert shop.client.post("/api/portal/payments/", body, format="json").status_code == 400
