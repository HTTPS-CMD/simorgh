"""Queue, retries, reconciliation. Orders call the order_* hooks; the hooks do nothing while the integration is off."""
import logging
import time
from datetime import timedelta

from django.core.cache import cache
from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from apps.audit_logs.services import audit
from apps.common.crypto import encrypt
from apps.common.exceptions import BusinessError, ConflictError
from apps.inventory import services as inventory
from apps.inventory.models import Inventory, StockMovement
from apps.orders.models import Order
from apps.products.models import Product

from .adapters import AdapterError, available_adapters, get_adapter
from .adapters.base import DocumentLine, SalesDocument
from .models import (
    Discrepancy,
    IntegrationConfig,
    IntegrationDocumentReference,
    IntegrationJob,
    IntegrationLog,
    IntegrationMapping,
    SyncHistory,
)

logger = logging.getLogger(__name__)
K = IntegrationJob.Kind
STUCK_AFTER = timedelta(minutes=10)


def get_config():
    return IntegrationConfig.objects.get_or_create(code="parsian")[0]


def update_config(*, user, secret=None, **values):
    with transaction.atomic():
        config = IntegrationConfig.objects.select_for_update().get(pk=get_config().pk)
        if "adapter" in values and values["adapter"] not in {a.code for a in available_adapters()}:
            raise BusinessError("این رابط در دسترس نیست.")
        old = {k: getattr(config, k) for k in values}
        for key, value in values.items():
            setattr(config, key, value)
        if secret:
            config.encrypted_secret = encrypt(secret)
        config.save()
        audit("integration.config", config, old=old, new=values | ({"secret": "changed"} if secret else {}), user=user)
    return config


def _log(operation, success, message="", job=None, started=None):
    IntegrationLog.objects.create(operation=operation, success=success, message=str(message)[:500], job=job,
                                  duration_ms=int((time.monotonic() - started) * 1000) if started else 0)


def check_health():
    config, started = get_config(), time.monotonic()
    try:
        message, ok = get_adapter(config).health_check(), True
    except AdapterError as exc:
        message, ok = str(exc), False
    _log("health_check", ok, message, started=started)
    IntegrationConfig.objects.filter(pk=config.pk).update(last_health_at=timezone.now(), last_health_ok=ok, last_health_message=message[:300])
    return ok, message


# ------------------------------------------------------------------ queue
def _enqueue(kind, order, key):
    from .tasks import run_job

    job, created = IntegrationJob.objects.get_or_create(idempotency_key=key, defaults={"kind": kind, "order": order, "next_run_at": timezone.now()})
    if created:
        Order.objects.filter(pk=order.pk).update(parsian_sync_status=Order.SyncStatus.PENDING)
        order.parsian_sync_status = Order.SyncStatus.PENDING
        transaction.on_commit(lambda: run_job.delay(job.pk))
    return created


def order_approved(order):
    if get_config().is_enabled:
        _enqueue(K.ORDER_CREATE, order, f"{order.number}:create")


def order_changed(order):
    if order.integration_jobs.filter(kind=K.ORDER_CREATE).exists():
        revision = order.integration_jobs.filter(kind=K.ORDER_UPDATE).count() + 1
        _enqueue(K.ORDER_UPDATE, order, f"{order.number}:update:{revision}")


def order_cancelled(order):
    if order.integration_jobs.filter(kind=K.ORDER_CREATE).exists():
        _enqueue(K.ORDER_CANCEL, order, f"{order.number}:cancel")


def order_shipped(order):
    if order.integration_jobs.filter(kind=K.ORDER_CREATE).exists():
        _enqueue(K.DELIVERY, order, f"{order.number}:delivery")


def backlog():
    """Approved orders that never reached Parsian, for example because the integration was off."""
    return Order.objects.filter(status__in=Order.COMMITTED).exclude(integration_jobs__kind=K.ORDER_CREATE)


@transaction.atomic
def enqueue_backlog(user, order_ids=None):
    if not get_config().is_enabled:
        raise BusinessError("ابتدا اتصال را فعال کنید.")
    orders = backlog().order_by("pk")
    if order_ids:
        orders = orders.filter(pk__in=order_ids)
    count = 0
    for order in orders[:500]:
        count += _enqueue(K.ORDER_CREATE, order, f"{order.number}:create")
        if order.shipped_at:
            _enqueue(K.DELIVERY, order, f"{order.number}:delivery")
    audit("integration.backlog", get_config(), new={"count": count}, user=user)
    return count


def external_codes(products) -> dict:
    """Manual mapping first, then the unique Parsian code on the product. Names are never used."""
    ids = [p.pk for p in products]
    codes = {p.pk: p.parsian_code for p in products if p.parsian_code}
    codes |= dict(IntegrationMapping.objects.filter(product__in=ids).values_list("product_id", "external_code"))
    return codes


def _document(job, config):
    order = job.order
    items = list(order.items.select_related("product"))
    codes = external_codes([i.product for i in items])
    missing = [i.sku for i in items if i.product_id not in codes]
    if missing:
        raise AdapterError("کد پارسیان این کالاها مشخص نیست: " + "، ".join(missing))
    return SalesDocument(
        idempotency_key=job.idempotency_key, order_number=order.number, customer_code=order.customer.code,
        customer_name=order.customer.business_name, tax=order.tax_total, shipping=order.shipping_cost, total=order.total,
        reserve_stock=config.stock_strategy == IntegrationConfig.StockStrategy.ORDER,
        lines=tuple(DocumentLine(codes[i.product_id], i.name, i.quantity, i.unit_price, i.line_total) for i in items))


def _execute(job, adapter, config) -> str:
    existing = IntegrationDocumentReference.objects.filter(idempotency_key=job.idempotency_key).first()
    if existing:
        return existing.external_id
    # A previous attempt may have succeeded without us hearing back, so always ask before creating.
    found = adapter.find_document(job.idempotency_key)
    if found:
        return found
    if job.kind == K.ORDER_CREATE:
        return adapter.create_order(_document(job, config))
    parent = IntegrationDocumentReference.objects.filter(order=job.order, kind=K.ORDER_CREATE).first()
    if parent is None:
        raise AdapterError("سفارش اصلی هنوز در پارسیان ثبت نشده است.", retryable=True)
    if job.kind == K.ORDER_CANCEL:
        return adapter.cancel_order(parent.external_id, job.idempotency_key)
    method = adapter.update_order if job.kind == K.ORDER_UPDATE else adapter.create_delivery
    return method(parent.external_id, _document(job, config))


def _claim(job_id):
    with transaction.atomic():
        job = IntegrationJob.objects.select_for_update(skip_locked=True).filter(pk=job_id).first()
        if job is None or not (job.status == "pending" or (job.status == "running" and job.started_at < timezone.now() - STUCK_AFTER)):
            return None
        job.status, job.started_at = "running", timezone.now()
        job.save()
        return job


def process_job(job_id):
    config = get_config()
    if not config.is_enabled:
        return None  # jobs wait in the queue; nothing is sent while the integration is off
    if _claim(job_id) is None:
        return None
    job = IntegrationJob.objects.select_related("order__customer").get(pk=job_id)
    started = time.monotonic()
    try:
        external_id = _execute(job, get_adapter(config), config)
    except Exception as exc:  # any failure must leave the job in a visible state
        known = isinstance(exc, AdapterError)
        if not known:
            logger.exception("integration job %s failed", job.pk)
        message = str(exc) if known else f"خطای پیش‌بینی‌نشده: {type(exc).__name__}"
        job.retry_count += 1
        retry = (exc.retryable if known else True) and job.retry_count < config.max_retries
        job.status, job.last_error = "pending" if retry else "failed", message[:500]
        job.next_run_at = timezone.now() + timedelta(minutes=min(2 ** job.retry_count, 240))
        job.save()
        _log(job.kind, False, message, job, started)
        if not retry:
            _set_order_status(job.order)
        return job
    with transaction.atomic():
        IntegrationDocumentReference.objects.get_or_create(
            idempotency_key=job.idempotency_key, defaults={"order": job.order, "kind": job.kind, "external_id": external_id})
        job.status, job.last_error, job.finished_at = "done", "", timezone.now()
        job.save()
        _log(job.kind, True, f"شناسه سند: {external_id}", job, started)
        _set_order_status(job.order)
    return job


def _set_order_status(order):
    states = set(order.integration_jobs.values_list("status", flat=True))
    status = "failed" if "failed" in states else "pending" if states & {"pending", "running"} else "synced"
    Order.objects.filter(pk=order.pk).update(parsian_sync_status=status)


@transaction.atomic
def retry_job(job_id, user):
    from .tasks import run_job

    job = IntegrationJob.objects.select_for_update().get(pk=job_id)
    if job.status not in ("failed", "pending"):
        raise BusinessError("این عملیات قابل ارسال مجدد نیست.")
    job.status, job.retry_count, job.next_run_at = "pending", 0, timezone.now()
    job.save()
    _set_order_status(job.order)
    audit("integration.retry", job, user=user)
    transaction.on_commit(lambda: run_job.delay(job.pk))
    return job


# -------------------------------------------------------------- inventory
def sync_inventory(*, trigger, user=None):
    config = get_config()
    if not config.is_enabled:
        raise BusinessError("اتصال پارسیان غیرفعال است.", "integration_disabled")
    if not cache.add("parsian-inventory-sync", 1, 900):
        raise ConflictError("یک همگام‌سازی در حال اجراست.", "sync_running")
    history, started = SyncHistory.objects.create(trigger=trigger, user=user), time.monotonic()
    try:
        rows = get_adapter(config).fetch_products()
        if not rows:
            raise AdapterError("پارسیان هیچ کالایی برنگرداند؛ برای ایمنی تغییری اعمال نشد.")
        _compare(rows, config, history)
        history.success = True
        IntegrationConfig.objects.filter(pk=config.pk).update(last_sync_at=timezone.now())
    except AdapterError as exc:
        history.success, history.error = False, str(exc)[:500]
    except Exception as exc:
        logger.exception("inventory sync failed")
        history.success, history.error = False, f"خطای پیش‌بینی‌نشده: {type(exc).__name__}"
    finally:
        history.finished_at = timezone.now()
        history.save()
        _log("inventory_sync", bool(history.success), history.error or f"{history.received} کالا دریافت شد", started=started)
        cache.delete("parsian-inventory-sync")
    return history


@transaction.atomic
def _compare(rows, config, history):
    # A product may appear once per warehouse in Parsian; quantities are added up.
    remote, names = {}, {}
    for row in rows:
        remote[row.code] = remote.get(row.code, 0) + row.quantity
        names[row.code] = row.name
    products = {p.pk: p for p in Product.objects.filter(Q(parsian_code__isnull=False) | Q(integration_mapping__isnull=False))}
    local = {code: products[pk] for pk, code in external_codes(products.values()).items()}
    physical = dict(Inventory.objects.order_by().values("product").annotate(q=Sum("physical")).values_list("product", "q"))
    # Goods that left here but whose delivery is not in Parsian yet would look like a difference, and must not be added back.
    in_transit = set(IntegrationJob.objects.exclude(status="done").values_list("order__items__product_id", flat=True))
    in_transit |= set(backlog().filter(shipped_at__isnull=False).values_list("items__product_id", flat=True))
    found = []
    for code, quantity in remote.items():
        product = local.get(code)
        if product is None:
            found.append(Discrepancy(kind="missing_local", external_code=code, external_name=names[code][:200], remote_quantity=quantity))
            continue
        history.matched += 1
        have = physical.get(product.pk, 0)
        if quantity != have:
            base = {"external_code": code, "external_name": names[code][:200], "product": product, "local_quantity": have, "remote_quantity": quantity}
            if not config.apply_inventory:
                found.append(Discrepancy(kind="quantity", **base))
            elif product.pk in in_transit:
                found.append(Discrepancy(kind="blocked", note="سند ارسال‌نشده برای این کالا وجود دارد.", **base))
            else:
                try:
                    with transaction.atomic():
                        _apply_remote(product, quantity)
                    history.updated += 1
                except BusinessError as exc:
                    found.append(Discrepancy(kind="blocked", note=str(exc.message)[:300], **base))
        Product.objects.filter(pk=product.pk).update(last_inventory_sync=timezone.now())
    for code, product in local.items():
        if code not in remote:
            found.append(Discrepancy(kind="missing_remote", external_code=code, external_name=product.name, product=product,
                                     local_quantity=physical.get(product.pk, 0)))
    Discrepancy.objects.filter(is_open=True).update(is_open=False, updated_at=timezone.now())
    Discrepancy.objects.bulk_create(found)
    history.received, history.discrepancies = len(remote), len(found)


def _apply_remote(product, quantity):
    """Parsian gives one total, so it is applied to the only warehouse that holds the product."""
    if quantity < 0:
        raise BusinessError("موجودی منفی در پارسیان")
    rows = list(Inventory.objects.filter(product=product).select_related("warehouse"))
    if len(rows) > 1:
        raise BusinessError("کالا در چند انبار موجود است؛ اصلاح دستی لازم است.")
    warehouse = rows[0].warehouse if rows else inventory.default_warehouse()
    inventory.adjust(product, warehouse, quantity, user=None, reason="همگام‌سازی با پارسیان", kind=StockMovement.Type.SYNC)
