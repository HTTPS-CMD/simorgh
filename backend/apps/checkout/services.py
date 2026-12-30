"""Paying an order: one path for every method, from the first click to the entry in the books.

Rules that hold everywhere below
- The amount comes from the order on the server, never from the browser or the gateway.
- Nothing a gateway sends through the customer's browser proves a payment; only our own verify call does.
- Only a `pending` transaction can be verified. An attempt that was replaced or whose order changed is never verified, and
  PayStar returns unverified money to the payer by itself. So an order cannot be paid twice by two open tabs.
- Network calls never run inside a database transaction. A row is claimed first (`verifying_at`), then the call is made.
"""
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.audit_logs.services import audit
from apps.common.crypto import decrypt, encrypt
from apps.common.exceptions import BusinessError, ConflictError
from apps.common.numbering import next_number
from apps.common.text import ascii_digits
from apps.notifications.services import notify_staff
from apps.orders.models import Order
from apps.payments.models import Payment
from apps.payments.services import approve_payment, create_payment

from . import paystar
from .banking import mask_card
from .models import CARD, PAYSTAR, PaymentCard, PaymentMethod, PaymentTransaction
from .money import same_amount

logger = logging.getLogger(__name__)
S = PaymentTransaction.Status
CLAIM = timedelta(seconds=90)
GATEWAY_LIFE = timedelta(minutes=30)
BACKOFF = [1, 2, 3, 5, 10, 20, 30, 60]  # minutes between inquiries


def callback_url() -> str:
    return f"{settings.PUBLIC_BASE_URL.rstrip('/')}/api/public/pay/paystar/callback/"


# ---------------------------------------------------------------- methods
def problems(method) -> list[str]:
    """What is still missing before customers can use this method."""
    found = []
    if method.code == CARD:
        if not PaymentCard.objects.filter(is_active=True, bank_account__is_active=True).exists():
            found.append("هیچ کارت فعالی ثبت نشده است.")
        return found
    if not method.gateway_id:
        found.append("شناسهٔ درگاه وارد نشده است.")
    if not method.sign_key:
        found.append("کلید امضا وارد نشده است.")
    if method.bank_account is None or not method.bank_account.is_active:
        found.append("حساب بانکی تسویه انتخاب نشده است.")
    try:
        paystar.base_url(method.server_location)
    except paystar.PaystarError as exc:
        found.append(exc.message)
    if not callback_url().startswith("https://") and not settings.PAYSTAR_ALLOW_LOCAL_STUB:
        found.append("نشانی سایت (PUBLIC_BASE_URL) باید با https شروع شود.")
    return found


def limits(method):
    low, high = method.min_amount, method.max_amount
    if method.code == PAYSTAR:
        low = max(low or 0, paystar.MIN_AMOUNT)
        high = min(high or paystar.MAX_AMOUNT, paystar.MAX_AMOUNT)
    return low, high


def available_methods(amount):
    """Enabled, complete and suitable for this amount, in the order the admin chose."""
    result = []
    for method in PaymentMethod.objects.filter(is_enabled=True).select_related("bank_account"):
        low, high = limits(method)
        if problems(method) or (low and amount < low) or (high and amount > high):
            continue
        result.append(method)
    return result


@transaction.atomic
def update_method(method, values, *, user):
    keys = ("is_enabled", "title", "description", "sort_order", "min_amount", "max_amount", "bank_account_id", "server_location")
    old = {k: getattr(method, k) for k in keys}
    changed = [k for k in ("gateway_id", "sign_key") if values.get(k)]
    for key, value in values.items():
        if key in ("gateway_id", "sign_key") and not value:
            continue  # an empty secret means "keep the one you have"
        setattr(method, key, value)
    if method.min_amount and method.max_amount and method.min_amount > method.max_amount:
        raise BusinessError("حداقل مبلغ از حداکثر بیشتر است.", fields={"min_amount": ["از حداکثر بیشتر است."]})
    if method.is_enabled and (missing := problems(method)):
        raise BusinessError(f"این روش هنوز کامل نیست: {' '.join(missing)}", "method_incomplete", fields={"is_enabled": missing})
    method.save()
    audit("payment_method.update", method, old=old, new={k: getattr(method, k) for k in keys}, user=user,
          summary="، ".join({"gateway_id": "شناسهٔ درگاه عوض شد", "sign_key": "کلید امضا عوض شد"}[k] for k in changed))
    return method


# ------------------------------------------------------------- starting
def payable_order(order):
    """The amount to pay now, or an error that tells the customer why there is nothing to pay."""
    if order.status not in Order.COMMITTED:
        raise BusinessError("این سفارش هنوز تأیید نشده یا لغو شده است.", "not_payable")
    if order.amount_due <= 0:
        raise BusinessError("مبلغ این سفارش کامل پرداخت شده است.", "already_paid")
    if Payment.objects.filter(order=order, status="pending", direction="in").exists():
        raise ConflictError("یک پرداخت برای این سفارش در انتظار بررسی است.", "payment_in_review")
    return order.amount_due


def _replace_open(order):
    """Closes an unfinished attempt before a new one starts, unless money may already be on its way."""
    current = PaymentTransaction.objects.filter(order=order, status__in=PaymentTransaction.OPEN).first()
    if current is None:
        return
    if current.status == S.AWAITING_REVIEW:
        raise ConflictError("رسید شما در انتظار بررسی است.", "payment_in_review")
    if current.method == PAYSTAR and current.gateway_ref:
        answer = check_transaction(current.pk)
        current.refresh_from_db()
        # Without a callback we never verify, and PayStar returns unverified money. Only a payment that is being settled blocks a new one.
        settling = current.verify_sent_at or current.encrypted_callback or (
            answer == "VERIFY_PENDING" and current.created_at > timezone.now() - GATEWAY_LIFE)
        if current.status == S.PENDING and settling:
            raise ConflictError("نتیجهٔ پرداخت قبلی هنوز روشن نیست. چند دقیقه بعد دوباره امتحان کنید.", "payment_in_progress")
    PaymentTransaction.objects.filter(Q(verifying_at=None) | Q(verifying_at__lt=timezone.now() - CLAIM), pk=current.pk, status=S.PENDING).update(
        status=S.CANCELED, message="پرداخت تازه‌ای جای این یکی را گرفت.", next_check_at=None, updated_at=timezone.now())


def start_payment(order, method_code, *, user, card_id=None):
    """Returns the new transaction and, for a gateway, the address to send the customer to."""
    amount = payable_order(order)
    method = next((m for m in available_methods(amount) if m.code == method_code), None)
    if method is None:
        raise BusinessError("این روش پرداخت در حال حاضر فعال نیست.", "method_unavailable")
    _replace_open(order)
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        amount = payable_order(order)
        if PaymentTransaction.objects.filter(order=order, status__in=PaymentTransaction.OPEN).exists():
            raise ConflictError("پرداخت دیگری برای این سفارش در جریان است.", "payment_in_progress")
        now, number = timezone.now(), next_number("TRX")
        item = PaymentTransaction(number=number, order=order, customer=order.customer, method=method.code, amount=amount)
        if method.code == CARD:
            cards = PaymentCard.objects.filter(is_active=True, bank_account__is_active=True)
            card = cards.filter(pk=card_id).first() if card_id else cards.first()
            if card is None:
                raise BusinessError("این کارت دیگر فعال نیست.", "method_unavailable")
            item.card, item.card_snapshot, item.bank_account = card, card.public(), card.bank_account
            item.expires_at = now + timedelta(minutes=card.deadline_minutes)
        else:
            item.bank_account, item.server_location = method.bank_account, method.server_location
            item.gateway_order_id = f"{number.replace('-', '')}{secrets.token_hex(4)}"
            item.expires_at, item.next_check_at = now + GATEWAY_LIFE, now + timedelta(minutes=5)
        item.save()
        audit("transaction.start", item, new={"number": number, "order": order.number, "method": method.code, "amount": amount}, user=user)
    return (item, None) if method.code == CARD else (item, _open_gateway(item, method))


def _client(item, method=None):
    """Uses the server location stored on the transaction, so a change in the settings never moves a running payment."""
    method = method or PaymentMethod.objects.get(code=PAYSTAR)
    return paystar.Paystar(method.gateway_id, method.sign_key, item.server_location)


def _open_gateway(item, method):
    try:
        client = _client(item, method)
        data = client.create(item.gateway_order_id, item.amount, callback_url())
    except paystar.PaystarError as exc:
        # Without a token the customer never reached the bank, so no money can have moved.
        logger.warning("paystar create failed: %s kind=%s status=%s", item.number, exc.kind, exc.status)
        PaymentTransaction.objects.filter(pk=item.pk).update(
            status=S.FAILED, message=exc.message[:300], next_check_at=None, raw_response={"create": {"error": exc.kind, "status": exc.status}})
        if not exc.ambiguous:
            notify_staff("payments.settings", "خطا در اتصال به پی‌استار", exc.message, "/admin/payments/paystar")
        raise BusinessError("اتصال به درگاه پرداخت برقرار نشد. مبلغی از حساب شما کم نشده است؛ دوباره امتحان کنید یا روش دیگری را انتخاب کنید.", "gateway_unavailable") from None
    item.gateway_ref, item.encrypted_token = data["ref_num"], encrypt(data["token"])
    item.raw_response = {"create": _clean(data)}
    item.save(update_fields=["gateway_ref", "encrypted_token", "raw_response", "updated_at"])
    return client.payment_url(data["token"])


_KEEP = ("status", "message", "ref_num", "order_id", "payment_amount", "price", "transaction_id", "ref_id", "tracking_code", "payment_date")


def _clean(data) -> dict:
    """Only harmless fields are kept: no token, no signature, and the card number masked."""
    result = {k: str(data[k])[:120] for k in _KEEP if data.get(k) not in (None, "")}
    if data.get("card_number"):
        result["card_number"] = mask_card(data["card_number"])
    return result


# --------------------------------------------------------------- PayStar
def handle_callback(form: dict):
    """`form` came through the customer's browser. It only tells us which transaction to look at."""
    order_id, ref = form.get("order_id", ""), form.get("ref_num", "")
    if not order_id or not ref:
        return None
    item = PaymentTransaction.objects.filter(method=PAYSTAR, gateway_order_id=order_id, gateway_ref=ref).first()
    if item is None or item.status != S.PENDING or item.verified_at:
        return item  # unknown, or a refresh of something already settled
    card, tracking = form.get("card_number", ""), form.get("tracking_code", "")
    if form.get("status") == "1" and card and tracking:
        now = timezone.now()
        claimed = PaymentTransaction.objects.filter(
            Q(verifying_at=None) | Q(verifying_at__lt=now - CLAIM), pk=item.pk, status=S.PENDING, verified_at=None
        ).update(verifying_at=now, encrypted_callback=encrypt(f"{card}#{tracking}"), next_check_at=now + timedelta(minutes=1), updated_at=now)
        if claimed:
            item.refresh_from_db()
            item.raw_response = {**item.raw_response, "callback": _clean(form)}
            item.save(update_fields=["raw_response"])
            _verify(item)
    else:
        check_transaction(item.pk)
    item.refresh_from_db()
    return item


def _verify(item):
    """Needs the claim. Ends in `paid`, `failed`, or stays `pending` for the retry job."""
    order = Order.objects.get(pk=item.order_id)
    if order.status not in Order.COMMITTED or order.amount_due < item.amount:
        return _close(item.pk, S.FAILED, "سفارش در این فاصله تغییر کرده بود. پرداخت را تأیید نکردیم و بانک مبلغ را حداکثر تا ۷۲ ساعت برمی‌گرداند.")
    card, _, tracking = decrypt(item.encrypted_callback).partition("#")
    PaymentTransaction.objects.filter(pk=item.pk).update(verify_sent_at=timezone.now())
    try:
        data = _client(item).verify(item.gateway_ref, item.amount, card, tracking)
    except paystar.PaystarError as exc:
        logger.warning("paystar verify: %s kind=%s status=%s", item.number, exc.kind, exc.status)
        PaymentTransaction.objects.filter(pk=item.pk).update(verifying_at=None, message=exc.message[:300])
        if exc.kind == "mismatch":
            return _flag(item.pk, exc.message)
        if exc.ambiguous and exc.status is None:
            return _later(item.pk)
        return check_transaction(item.pk)
    _verified(item.pk, data, tracking, card)


def _verified(pk, data, tracking, card, source="verify"):
    """Writes down that the gateway confirmed the money before anything else can go wrong, then settles the books."""
    with transaction.atomic():
        item = PaymentTransaction.objects.select_for_update().get(pk=pk)
        if item.verified_at is None:
            item.verified_at, item.verifying_at = timezone.now(), None
            item.tracking_code, item.masked_card = str(tracking)[:80], mask_card(card)
            item.raw_response = {**item.raw_response, source: _clean(data)}
            item.next_check_at = timezone.now()
            item.save()
    settle(pk)


def settle(pk):
    """Books a confirmed gateway payment exactly once. Safe to call again."""
    try:
        with transaction.atomic():
            item = PaymentTransaction.objects.select_for_update().get(pk=pk)
            if item.status == S.PAID or item.verified_at is None:
                return item
            order = Order.objects.select_for_update().get(pk=item.order_id)
            payment = create_payment(
                method=Payment.Method.ONLINE, amount=item.amount, paid_on=timezone.localdate(item.verified_at), user=None, customer=item.customer,
                order=order if order.status in Order.COMMITTED else None, bank_account=item.bank_account,
                tracking_number=item.tracking_code[:60] or item.gateway_ref[:60], counterparty_account=item.masked_card,
                idempotency_key=f"transaction:{item.pk}", description=f"پرداخت اینترنتی پی‌استار، {item.number}")
            approve_payment(payment.pk, user=None)
            item.payment, item.status, item.paid_at = payment, S.PAID, item.verified_at
            item.message, item.next_check_at, item.needs_attention = "", None, False
            item.encrypted_callback = item.encrypted_token = ""
            item.save()
            audit("transaction.paid", item, old={"status": "pending"}, new={"status": "paid", "tracking": item.tracking_code})
            return item
    except BusinessError as exc:
        # The money is ours but the books refused it, for example because the period is closed. Staff must see that.
        logger.error("transaction %s verified but not booked: %s", pk, exc.message)
        _flag(pk, f"پرداخت تأیید شد ولی ثبت آن در حساب‌ها ممکن نشد: {exc.message}")


def _close(pk, status, message):
    now = timezone.now()
    PaymentTransaction.objects.filter(pk=pk, status=S.PENDING, verified_at=None).update(
        status=status, message=message[:300], next_check_at=None, verifying_at=None, encrypted_callback="", encrypted_token="", updated_at=now)


def _later(pk):
    item = PaymentTransaction.objects.get(pk=pk)
    if item.status == S.PENDING:
        wait = BACKOFF[min(item.checks, len(BACKOFF) - 1)]
        PaymentTransaction.objects.filter(pk=pk).update(checks=item.checks + 1, next_check_at=timezone.now() + timedelta(minutes=wait))


def _flag(pk, message):
    updated = PaymentTransaction.objects.filter(pk=pk, needs_attention=False).update(needs_attention=True, message=message[:300])
    _later(pk)
    if updated:
        notify_staff("payments.approve", "یک پرداخت اینترنتی به بررسی نیاز دارد", message[:300], "/admin/payments/transactions")


def check_transaction(pk):
    """Asks PayStar about one pending transaction and acts on the answer. Returns the gateway's own status text, or None."""
    item = PaymentTransaction.objects.get(pk=pk)
    if item.method != PAYSTAR or item.status != S.PENDING:
        return None
    if item.verified_at:
        settle(pk)
        return "SUCCEED"
    if item.verifying_at and item.verifying_at > timezone.now() - CLAIM:
        return None
    if not item.gateway_ref:
        _close(pk, S.FAILED, "پرداخت آغاز نشد.")
        return None
    try:
        data = _client(item).inquiry(item.gateway_ref)
    except paystar.PaystarError as exc:
        logger.warning("paystar inquiry: %s kind=%s status=%s", item.number, exc.kind, exc.status)
        _later(pk)
        return None
    if data.get("ref_num") != item.gateway_ref or data.get("order_id") != item.gateway_order_id or not same_amount(data.get("payment_amount"), item.amount):
        _flag(pk, "پاسخ استعلام پی‌استار با این تراکنش هم‌خوان نبود.")
        return None
    state = str(data.get("status") or "")
    PaymentTransaction.objects.filter(pk=pk).update(raw_response={**item.raw_response, "inquiry": _clean(data)})
    now = timezone.now()
    if state == "SUCCEED":
        if item.verify_sent_at:  # our verify reached PayStar although its answer did not reach us
            _verified(pk, data, data.get("tracking_code") or "", data.get("card_number") or "", source="inquiry")
        else:
            _flag(pk, "پی‌استار این تراکنش را موفق می‌داند ولی تأیید ما ثبت نشده است. از پنل پی‌استار بررسی کنید.")
    elif state == "CANCELED":
        _close(pk, S.CANCELED, "پرداخت را لغو کردید.")
    elif state in ("FAILED", "UNVERIFIED", "REVERSED"):
        _close(pk, S.FAILED, "پرداخت انجام نشد. اگر مبلغی از حساب شما کم شده باشد، حداکثر تا ۷۲ ساعت برمی‌گردد.")
    elif state == "VERIFY_PENDING" and item.encrypted_callback and now < item.created_at + GATEWAY_LIFE + timedelta(minutes=paystar.VERIFY_MINUTES):
        if PaymentTransaction.objects.filter(pk=pk, status=S.PENDING, verified_at=None, checks=item.checks).filter(
                Q(verifying_at=None) | Q(verifying_at__lt=now - CLAIM)).update(verifying_at=now, checks=item.checks + 1):
            _retry_verify(pk)
    elif state == "INIT" and item.expires_at and now > item.expires_at:
        _close(pk, S.EXPIRED, "مهلت پرداخت تمام شد.")
    else:
        _later(pk)
    return state


def _retry_verify(pk):
    """One more verify after an inquiry said that PayStar still waits for it. Never loops back into the inquiry."""
    item = PaymentTransaction.objects.get(pk=pk)
    card, _, tracking = decrypt(item.encrypted_callback).partition("#")
    order = Order.objects.get(pk=item.order_id)
    if order.status not in Order.COMMITTED or order.amount_due < item.amount:
        return _close(pk, S.FAILED, "سفارش در این فاصله تغییر کرده بود. بانک مبلغ را حداکثر تا ۷۲ ساعت برمی‌گرداند.")
    PaymentTransaction.objects.filter(pk=pk).update(verify_sent_at=timezone.now())
    try:
        data = _client(item).verify(item.gateway_ref, item.amount, card, tracking)
    except paystar.PaystarError as exc:
        PaymentTransaction.objects.filter(pk=pk).update(verifying_at=None)
        return _flag(pk, exc.message) if exc.kind == "mismatch" else _later(pk)
    _verified(pk, data, tracking, card)


def give_up(item, *, user, note):
    """Staff close an attempt that PayStar's own panel shows as unpaid. A confirmed payment can never be closed this way."""
    if not note:
        raise BusinessError("دلیل را بنویسید.", fields={"note": ["الزامی است."]})
    if item.status != S.PENDING or item.verified_at:
        raise ConflictError("این تراکنش دیگر باز نیست.", "not_open")
    _close(item.pk, S.FAILED, note)
    PaymentTransaction.objects.filter(pk=item.pk).update(needs_attention=False, reviewed_by=user, reviewed_at=timezone.now())
    audit("transaction.close", item, old={"status": "pending"}, new={"status": "failed"}, summary=note, user=user)


def process_due():
    """Runs every minute: follows up unanswered gateway payments and closes card payments that ran out of time."""
    now = timezone.now()
    PaymentTransaction.objects.filter(method=CARD, status=S.PENDING, expires_at__lt=now).update(
        status=S.EXPIRED, message="مهلت پرداخت تمام شد.", updated_at=now)
    due = PaymentTransaction.objects.filter(method=PAYSTAR, status=S.PENDING, next_check_at__lte=now).order_by("next_check_at")
    for pk in list(due.values_list("pk", flat=True)[:50]):
        try:
            check_transaction(pk)
        except Exception:
            logger.exception("follow-up of transaction %s failed", pk)
            _later(pk)


# ---------------------------------------------------------- card to card
@transaction.atomic
def submit_receipt(item, *, user, receipt=None, tracking_number="", payer_last4="", paid_at=None):
    item = PaymentTransaction.objects.select_for_update(of=("self",)).select_related("order", "customer", "bank_account").get(pk=item.pk)
    if item.method != CARD or item.status != S.PENDING:
        raise ConflictError("این پرداخت دیگر در انتظار رسید نیست.", "already_submitted")
    if not PaymentMethod.objects.filter(code=CARD, is_enabled=True).exists() and item.created_at < timezone.now() - timedelta(days=1):
        raise BusinessError("این روش پرداخت در حال حاضر فعال نیست.", "method_unavailable")
    tracking_number = ascii_digits(tracking_number or "").strip()
    if receipt is None and not tracking_number:
        raise BusinessError("تصویر رسید یا شمارهٔ پیگیری را وارد کنید.", fields={"tracking_number": ["رسید یا شمارهٔ پیگیری لازم است."]})
    paid_at = paid_at or timezone.now()
    if paid_at > timezone.now() + timedelta(minutes=5):
        raise BusinessError("زمان پرداخت در آینده است.", fields={"paid_at": ["در آینده است."]})
    payment = create_payment(
        method=Payment.Method.CARD, amount=item.amount, paid_on=min(timezone.localdate(paid_at), timezone.localdate()), user=user, customer=item.customer, order=item.order,
        bank_account=item.bank_account, tracking_number=tracking_number, receipt=receipt, counterparty_account=f"****{payer_last4}" if payer_last4 else "",
        idempotency_key=f"transaction:{item.pk}", description=f"کارت به کارت، {item.number}")
    item.payment, item.receipt, item.tracking_code, item.payer_last4 = payment, receipt, tracking_number, payer_last4
    item.payer_paid_at, item.status, item.masked_card = paid_at, S.AWAITING_REVIEW, f"****{payer_last4}" if payer_last4 else ""
    item.save()
    audit("transaction.receipt", item, old={"status": "pending"}, new={"status": "awaiting_review", "tracking": tracking_number}, user=user)
    return item


def on_payment_reviewed(payment):
    """Called by payments in the same database transaction, so both screens where staff can review stay in step."""
    status = {"approved": S.PAID, "rejected": S.REJECTED}.get(payment.status)
    if status:
        PaymentTransaction.objects.filter(payment=payment, status=S.AWAITING_REVIEW).update(
            status=status, reviewed_by=payment.reviewed_by, reviewed_at=payment.reviewed_at, message=payment.review_note,
            paid_at=payment.reviewed_at if status == S.PAID else None, updated_at=timezone.now())
