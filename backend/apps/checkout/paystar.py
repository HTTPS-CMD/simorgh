"""PayStar gateway. Contract: docs.paystar.ir/docs/gateway and PayStar's own integration guide (both read in full).

Nothing here touches the database, writes a log line with a secret, or decides whether an order is paid.
"""
import hashlib
import hmac
import socket
from urllib.parse import urlencode, urlsplit

import requests
from django.conf import settings

from .money import same_amount, to_gateway

TIMEOUT = (8, 20)  # the documentation asks for at least ten seconds on verify and inquiry
MIN_AMOUNT, MAX_AMOUNT = 100_000, 500_000_000  # Rial, from the documentation
VERIFY_MINUTES = 10

STATUS_TEXT = {
    -1: "درخواست نامعتبر است.", -2: "درگاه در پی‌استار فعال نیست.", -3: "توکن تکراری است.", -4: "مبلغ از سقف درگاه بیشتر است.",
    -5: "شناسهٔ مرجع معتبر نیست.", -6: "این تراکنش قبلاً تأیید شده است.", -7: "پارامترها یا امضا معتبر نیست.",
    -8: "تراکنش قابل تأیید نیست.", -9: "تراکنش تأیید نشد.", -16: "موجودی کیف پول کارمزد درگاه کافی نیست.",
    -98: "تراکنش ناموفق بود.", -99: "خطای سامانهٔ پی‌استار.",
}


class PaystarError(Exception):
    """`kind`: dns, timeout, connection, http, auth, ip, response, mismatch, status, config."""

    AMBIGUOUS = {"timeout", "connection", "http", "response", "dns"}

    def __init__(self, kind, message, status=None):
        super().__init__(message)
        self.kind, self.message, self.status = kind, message, status

    @property
    def ambiguous(self):
        """True when PayStar may have done the work although we did not hear so."""
        return self.kind in self.AMBIGUOUS or self.status in (-6, -99)


def sign(key, *parts) -> str:
    return hmac.new(key.encode(), "#".join(str(p) for p in parts).encode(), hashlib.sha512).hexdigest()


def base_url(location) -> str:
    """Address for one server location. Only the hosts PayStar itself publishes get through."""
    url = settings.PAYSTAR_BASE_URLS.get(location, "")
    parts = urlsplit(url)
    if parts.scheme == "https" and parts.hostname in settings.PAYSTAR_ALLOWED_HOSTS:
        return url.rstrip("/")
    if settings.PAYSTAR_ALLOW_LOCAL_STUB and parts.scheme == "http" and parts.hostname in ("127.0.0.1", "localhost"):
        return url.rstrip("/")
    raise PaystarError("config", "نشانی درگاه برای این محل سرور تأیید نشده است.")


class Paystar:
    def __init__(self, gateway_id, sign_key, location):
        self.gateway_id, self.sign_key, self.base = gateway_id, sign_key, base_url(location)

    def _post(self, path, body):
        try:
            response = requests.post(self.base + path, json=body, timeout=TIMEOUT, allow_redirects=False,
                                     headers={"Authorization": f"Bearer {self.gateway_id}", "Accept": "application/json"})
        except requests.Timeout:
            raise PaystarError("timeout", "پی‌استار در مهلت مقرر پاسخ نداد.") from None
        except requests.ConnectionError as exc:
            dns = "NameResolution" in str(exc) or "getaddrinfo" in str(exc)
            raise PaystarError("dns" if dns else "connection", "نشانی پی‌استار پیدا نشد." if dns else "ارتباط با پی‌استار برقرار نشد.") from None
        except requests.RequestException:
            raise PaystarError("connection", "ارتباط با پی‌استار برقرار نشد.") from None
        try:
            result = response.json()
        except ValueError:
            result = None
        status = result.get("status") if isinstance(result, dict) else None
        if response.status_code == 401 or status == "unauthenticated":
            raise PaystarError("auth", "پی‌استار شناسهٔ درگاه را نپذیرفت.")
        if type(status) is int and status < 0:
            raise PaystarError("status", STATUS_TEXT.get(status, f"پی‌استار کد {status} برگرداند."), status)
        if response.status_code == 403:
            raise PaystarError("ip", "پی‌استار درخواست این سرور را نپذیرفت؛ آی‌پی سرور یا محل سرور را بررسی کنید.")
        if not 200 <= response.status_code < 300:
            raise PaystarError("http", f"پی‌استار با کد {response.status_code} پاسخ داد.")
        if type(status) is not int or status != 1 or not isinstance(result.get("data"), dict):
            raise PaystarError("response", "پاسخ پی‌استار قابل خواندن نبود.")
        return result["data"]

    def create(self, order_id, amount, callback):
        value = to_gateway(amount)
        data = self._post("/create", {"amount": value, "order_id": order_id, "callback": callback,
                                      "sign": sign(self.sign_key, value, order_id, callback)})
        ref, token = data.get("ref_num"), data.get("token")
        if data.get("order_id") != order_id or not (isinstance(ref, str) and ref and isinstance(token, str) and token):
            raise PaystarError("mismatch", "پاسخ پی‌استار با این سفارش هم‌خوان نبود.")
        if not same_amount(data.get("payment_amount"), amount):
            raise PaystarError("mismatch", "پی‌استار کارمزد را به مبلغ مشتری اضافه کرده است. در پنل پی‌استار، کارمزد را بر عهدهٔ پذیرنده بگذارید.")
        return data

    def payment_url(self, token):
        return f"{self.base}/payment?{urlencode({'token': token})}"

    def verify(self, ref_num, amount, card_number, tracking_code):
        value = to_gateway(amount)
        data = self._post("/verify", {"ref_num": ref_num, "amount": value, "sign": sign(self.sign_key, value, ref_num, card_number, tracking_code)})
        if data.get("ref_num") != ref_num or not same_amount(data.get("price"), amount):
            raise PaystarError("mismatch", "مبلغ یا شناسهٔ تأییدشده با سفارش هم‌خوان نیست.")
        return data

    def inquiry(self, ref_num):
        return self._post("/inquiry", {"ref_num": ref_num})


def diagnose(gateway_id, sign_key, location) -> list[dict]:
    """Step by step check for the admin. It asks about a reference that does not exist, so no payment is ever made."""
    steps = []

    def step(key, label, ok, detail=""):
        steps.append({"key": key, "label": label, "ok": ok, "detail": detail})
        return ok

    try:
        client = Paystar(gateway_id, sign_key, location)
    except PaystarError as exc:
        step("config", "نشانی درگاه", False, exc.message)
        return steps
    parts = urlsplit(client.base)
    try:
        socket.getaddrinfo(parts.hostname, parts.port or 443)
        step("dns", "پیدا کردن نشانی (DNS)", True, parts.hostname)
    except OSError:
        step("dns", "پیدا کردن نشانی (DNS)", False, f"سرور نتوانست {parts.hostname} را پیدا کند.")
        return steps
    try:
        client.inquiry("connectiontest")
    except PaystarError as exc:
        if exc.kind in ("timeout", "connection", "dns"):
            step("network", "اتصال به پی‌استار", False, exc.message)
            return steps
        step("network", "اتصال به پی‌استار", True)
        if exc.kind == "ip":
            step("ip", "دسترسی آی‌پی سرور", False, exc.message)
        elif exc.kind == "auth":
            step("auth", "شناسهٔ درگاه", False, exc.message)
        elif exc.kind == "status" and exc.status != -2:
            # An answer about the reference itself proves that the gateway id was accepted.
            step("auth", "شناسهٔ درگاه", True, "کلید امضا فقط هنگام یک پرداخت واقعی سنجیده می‌شود.")
        else:
            step("answer", "پاسخ پی‌استار", False, exc.message)
        return steps
    step("network", "اتصال به پی‌استار", True)
    step("auth", "شناسهٔ درگاه", True, "کلید امضا فقط هنگام یک پرداخت واقعی سنجیده می‌شود.")
    return steps
