from datetime import timedelta

from django.db.models import Count, F, Sum
from django.utils import timezone

from apps.accounting.services import bank_balances
from apps.checks.models import Check
from apps.customers.models import RegistrationRequest
from apps.finance.models import CreditRequest, CustomerAccount
from apps.finance.services import credit_summary
from apps.integrations.services import get_config
from apps.inventory.models import Inventory
from apps.orders.models import Order, OrderChangeRequest
from apps.payments.models import Payment
from apps.permissions.services import user_codes

from .registry import Filters, sales_by_brand, sales_daily


def _sum(qs, name):
    return str(qs.aggregate(s=Sum(name))["s"] or 0)


def staff_dashboard(user) -> dict:
    """Each block appears only when the user may see that data."""
    codes, today, data = user_codes(user), timezone.localdate(), {}
    month = Filters(today - timedelta(days=29), today)
    if "orders.view" in codes:
        by_status = dict(Order.objects.order_by().values("status").annotate(n=Count("id")).values_list("status", "n"))
        data["orders"] = {
            "by_status": by_status, "today": Order.objects.filter(submitted_at__date=today).count(),
            "pending_changes": OrderChangeRequest.objects.filter(status="pending").count(),
            "recent": [{"id": o.pk, "number": o.number, "customer": o.customer.business_name, "status": o.status, "status_display": o.get_status_display(), "total": str(o.total),
                        "created_at": o.created_at} for o in Order.objects.exclude(status="draft").select_related("customer")[:7]]}
    if "reports.sales" in codes:
        daily, brands = sales_daily(month), sales_by_brand(month)
        previous = sales_daily(Filters(today - timedelta(days=59), today - timedelta(days=30)))
        data["sales"] = {"series": [{"day": r["period"], "amount": str(r["amount"]), "orders": r["orders"]} for r in daily.rows], "total": str(daily.summary[0][1]),
                         "previous_total": str(previous.summary[0][1]), "orders": daily.summary[1][1],
                         "brands": [{"name": r["product__brand__name"], "amount": str(r["amount"])} for r in brands.rows[:6]]}
    if "registrations.review" in codes:
        data["registrations"] = {"pending": RegistrationRequest.objects.filter(status__in=["pending", "under_review"]).count()}
    if "finance.view" in codes:
        due = Check.objects.filter(status__in=Check.OUTSTANDING)
        approved = Payment.objects.filter(status="approved", paid_on__range=(month.start, month.end))
        data["finance"] = {
            "receivable": _sum(CustomerAccount.objects.filter(balance__gt=0), "balance"), "received": _sum(approved.filter(direction="in"), "amount"),
            "paid_out": _sum(approved.filter(direction="out"), "amount"), "pending_payments": Payment.objects.filter(status="pending").count(),
            "pending_amount": _sum(Payment.objects.filter(status="pending", direction="in"), "amount"), "checks_outstanding": _sum(due, "amount"),
            "checks_overdue": due.filter(due_date__lt=today).count(), "credit_requests": CreditRequest.objects.filter(status="pending").count(),
            "checks_soon": [{"id": c.pk, "number": c.number, "bank": c.bank, "customer": c.customer.business_name, "amount": str(c.amount), "due_date": c.due_date}
                            for c in due.select_related("customer").order_by("due_date")[:6]]}
        if "bank.view" in codes:
            data["finance"]["bank_total"] = str(sum(bank_balances().values()))
    if "inventory.view" in codes:
        free = F("reserved") + F("safety_stock")
        rows = Inventory.objects.filter(product__status="active").select_related("product")
        low = rows.filter(low_stock_threshold__gt=0, physical__lte=free + F("low_stock_threshold"))
        data["inventory"] = {"out": rows.filter(physical__lte=free).count(), "low": low.count(), "reserved": rows.aggregate(s=Sum("reserved"))["s"] or 0,
                             "items": [{"id": i.pk, "sku": i.product.sku, "name": i.product.name, "available": i.available, "threshold": i.low_stock_threshold}
                                       for i in low.order_by("physical")[:6]]}
    if "integration.view" in codes:
        config = get_config()
        data["integration"] = {"enabled": config.is_enabled, "adapter": config.adapter, "last_sync_at": config.last_sync_at}
    return data


def portal_dashboard(customer) -> dict:
    codes = user_codes(customer.user)
    orders = Order.objects.filter(customer=customer)
    S = Order.Status
    data = {
        "orders": {"total": orders.exclude(status=S.DRAFT).count(), "pending": orders.filter(status=S.PENDING).count(),
                   "awaiting_payment": orders.filter(status=S.AWAITING_PAYMENT).count(),
                   "in_progress": orders.filter(status__in=[S.APPROVED, S.PREPARING, S.READY, S.SHIPPED]).count(),
                   "recent": [{"id": o.pk, "number": o.number, "status": o.status, "status_display": o.get_status_display(), "payment_status": o.payment_status,
                               "payment_status_display": o.get_payment_status_display(), "total": str(o.total), "created_at": o.created_at} for o in orders[:6]]},
        "payments": [{"id": p.pk, "number": p.number, "amount": str(p.amount), "method_display": p.get_method_display(), "status": p.status, "status_display": p.get_status_display(),
                      "paid_on": p.paid_on, "receipt_url": p.receipt.url if p.receipt else None} for p in customer.payments.filter(direction="in").select_related("receipt")[:5]],
    }
    if "portal.finance" in codes:
        data["finance"] = {k: str(v) for k, v in credit_summary(customer).items() if k != "exposure"}
        checks = Check.objects.filter(customer=customer)
        reviewing = [Check.Status.RECEIVED, Check.Status.PENDING]
        data["checks"] = {"reviewing": checks.filter(status__in=reviewing).count(), "outstanding": checks.filter(status__in=Check.OUTSTANDING).count(), "bounced": checks.filter(status="bounced").count(),
                          "next": [{"id": c.pk, "number": c.number, "bank": c.bank, "amount": str(c.amount), "due_date": c.due_date, "status_display": c.get_status_display(), "status": c.status}
                                   for c in checks.filter(status__in=[*reviewing, *Check.OUTSTANDING]).order_by("due_date")[:4]]}
    return data


