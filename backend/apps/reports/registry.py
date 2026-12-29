"""Every report returns the same shape: columns, rows, summary and an optional chart. All figures come from the database."""
from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, F, IntegerField, Q, Sum, Value
from django.db.models.functions import Coalesce, Greatest, TruncDate
from django.utils import timezone

from apps.checks.models import Check
from apps.common.exceptions import BusinessError
from apps.common.jalali import jalali_month_key, jalali_year, to_jalali
from apps.finance.models import CustomerAccount, FinancialTransaction
from apps.finance.services import credit_summary
from apps.integrations.models import Discrepancy
from apps.inventory.models import Inventory, StockMovement
from apps.invoices.models import Invoice
from apps.orders.models import Order, OrderItem, OrderStatusHistory
from apps.payments.models import Payment
from apps.products.models import Product

ZERO = Value(0, DecimalField(max_digits=20, decimal_places=0))
MONEY, NUMBER, TEXT, DATE = "money", "number", "text", "date"


@dataclass
class Report:
    columns: list  # (key, title, type)
    rows: list
    summary: list = field(default_factory=list)  # (title, value, type)
    chart: dict | None = None


@dataclass
class Filters:
    start: date
    end: date
    product: int | None = None
    brand: int | None = None
    category: int | None = None
    customer: int | None = None
    customer_type: str | None = None
    department: int | None = None

    @classmethod
    def parse(cls, params):
        def day(key, default):
            try:
                return date.fromisoformat(params[key]) if params.get(key) else default
            except ValueError:
                raise BusinessError("تاریخ معتبر نیست.") from None

        def number(key):
            value = params.get(key)
            return int(value) if value and value.isdigit() else None

        today = timezone.localdate()
        start, end = day("start", today - timedelta(days=29)), day("end", today)
        if end < start or (end - start).days > 3660:
            raise BusinessError("بازهٔ زمانی معتبر نیست.")
        kind = params.get("customer_type")
        return cls(start, end, number("product"), number("brand"), number("category"), number("customer"),
                   kind if kind in ("retailer", "technician") else None, number("department"))


REPORTS = OrderedDict()


def report(key, title, permission, group, filters=()):
    def wrap(fn):
        REPORTS[key] = {"key": key, "title": title, "permission": permission, "group": group, "filters": ["dates", *filters], "run": fn}
        return fn
    return wrap


def _sum(expression, **kwargs):
    return Coalesce(Sum(expression, **kwargs), ZERO, output_field=DecimalField(max_digits=20, decimal_places=0))


def _lines(f: Filters):
    """Sold lines: approved orders only, dated by approval, without returned quantities."""
    qs = OrderItem.objects.filter(order__status__in=Order.COMMITTED, order__approved_at__date__range=(f.start, f.end))
    for key, value in (("product", f.product), ("product__brand", f.brand), ("order__customer", f.customer), ("order__customer_type", f.customer_type)):
        if value:
            qs = qs.filter(**{key: value})
    if f.category:
        qs = qs.filter(Q(product__category=f.category) | Q(product__category__parent=f.category))
    return qs.annotate(net_quantity=F("quantity") - F("returned_quantity"), net=(F("quantity") - F("returned_quantity")) * F("unit_price"))


SALES_FILTERS = ("customer", "customer_type", "brand", "product")


def _sales_over_time(f, bucket, title):
    daily = _lines(f).annotate(day=TruncDate("order__approved_at")).order_by().values("day").annotate(
        orders=Count("order", distinct=True), quantity=Sum("net_quantity"), amount=_sum("net"))
    groups = OrderedDict()
    if bucket == "day":
        for i in range((f.end - f.start).days + 1 if (f.end - f.start).days <= 370 else 0):
            groups[to_jalali(f.start + timedelta(days=i))] = [0, 0, Decimal(0)]
    for row in sorted(daily, key=lambda r: r["day"]):
        key = {"day": to_jalali, "month": jalali_month_key, "year": lambda d: str(jalali_year(d))}[bucket](row["day"])
        g = groups.setdefault(key, [0, 0, Decimal(0)])
        g[0] += row["orders"]
        g[1] += row["quantity"]
        g[2] += row["amount"]
    rows = [{"period": k, "orders": v[0], "quantity": v[1], "amount": v[2]} for k, v in groups.items()]
    return Report([("period", title, TEXT), ("orders", "تعداد سفارش", NUMBER), ("quantity", "تعداد کالا", NUMBER), ("amount", "فروش خالص", MONEY)], rows,
                  [("فروش خالص", sum((r["amount"] for r in rows), Decimal(0)), MONEY), ("سفارش", sum(r["orders"] for r in rows), NUMBER)],
                  {"type": "line" if bucket == "day" else "bar", "x": "period", "y": "amount"})


@report("sales-daily", "فروش روزانه", "reports.sales", "فروش", SALES_FILTERS)
def sales_daily(f):
    return _sales_over_time(f, "day", "روز")


@report("sales-monthly", "فروش ماهانه", "reports.sales", "فروش", SALES_FILTERS)
def sales_monthly(f):
    return _sales_over_time(f, "month", "ماه")


@report("sales-yearly", "فروش سالانه", "reports.sales", "فروش", SALES_FILTERS)
def sales_yearly(f):
    return _sales_over_time(f, "year", "سال")


def _sales_by(f, fields, columns, label):
    rows = list(_lines(f).order_by().values(*fields).annotate(orders=Count("order", distinct=True), quantity=Sum("net_quantity"), amount=_sum("net")).order_by("-amount")[:500])
    return Report([*columns, ("orders", "تعداد سفارش", NUMBER), ("quantity", "تعداد کالا", NUMBER), ("amount", "فروش خالص", MONEY)], rows,
                  [("فروش خالص", sum((r["amount"] for r in rows), Decimal(0)), MONEY)], {"type": "hbar", "x": label, "y": "amount"})


@report("sales-by-product", "فروش بر اساس محصول", "reports.sales", "فروش", SALES_FILTERS)
def sales_by_product(f):
    return _sales_by(f, ["product__sku", "product__name"], [("product__sku", "کد", TEXT), ("product__name", "محصول", TEXT)], "product__name")


@report("sales-by-brand", "فروش بر اساس برند", "reports.sales", "فروش", SALES_FILTERS)
def sales_by_brand(f):
    return _sales_by(f, ["product__brand__name"], [("product__brand__name", "برند", TEXT)], "product__brand__name")


def _by_customer(f):
    return _sales_by(f, ["order__customer__code", "order__customer__business_name"],
                     [("order__customer__code", "کد", TEXT), ("order__customer__business_name", "مشتری", TEXT)], "order__customer__business_name")


@report("sales-by-customer", "فروش بر اساس مشتری", "reports.sales", "فروش", ("brand", "product", "customer_type"))
def sales_by_customer(f):
    return _by_customer(f)


@report("sales-by-retailer", "فروش به فروشندگان", "reports.sales", "فروش", ("brand", "product"))
def sales_by_retailer(f):
    f.customer_type = "retailer"
    return _by_customer(f)


@report("sales-by-technician", "فروش به تعمیرکاران", "reports.sales", "فروش", ("brand", "product"))
def sales_by_technician(f):
    f.customer_type = "technician"
    return _by_customer(f)


@report("order-outcomes", "سفارش‌های موفق و لغوشده", "reports.sales", "فروش", ("customer", "customer_type"))
def order_outcomes(f):
    qs = Order.objects.filter(submitted_at__date__range=(f.start, f.end))
    if f.customer:
        qs = qs.filter(customer=f.customer)
    if f.customer_type:
        qs = qs.filter(customer_type=f.customer_type)
    found = {r["status"]: r for r in qs.order_by().values("status").annotate(count=Count("id"), amount=_sum("total"))}
    rows = [{"status": s.label, "count": found[s]["count"], "amount": found[s]["amount"]} for s in Order.Status if s in found]
    return Report([("status", "وضعیت", TEXT), ("count", "تعداد", NUMBER), ("amount", "مبلغ", MONEY)], rows,
                  [("تحویل‌شده", found.get("delivered", {}).get("count", 0), NUMBER), ("لغوشده", found.get("cancelled", {}).get("count", 0), NUMBER),
                   ("ردشده", found.get("rejected", {}).get("count", 0), NUMBER)], {"type": "hbar", "x": "status", "y": "count"})


# ---------------------------------------------------------------- finance
def _accounts(f):
    qs = CustomerAccount.objects.select_related("customer")
    if f.customer:
        qs = qs.filter(customer=f.customer)
    if f.customer_type:
        qs = qs.filter(customer__customer_type=f.customer_type)
    return qs


@report("customer-balances", "ماندهٔ حساب و بدهی مشتریان", "reports.finance", "مالی", ("customer", "customer_type"))
def customer_balances(f):
    rows = [{"code": a.customer.code, "name": a.customer.business_name, "debit": a.total_debit, "credit": a.total_credit, "balance": a.balance} for a in _accounts(f).order_by("-balance")]
    return Report([("code", "کد", TEXT), ("name", "مشتری", TEXT), ("debit", "گردش بدهکار", MONEY), ("credit", "گردش بستانکار", MONEY), ("balance", "مانده", MONEY)], rows,
                  [("مجموع بدهی مشتریان", sum((r["balance"] for r in rows if r["balance"] > 0), Decimal(0)), MONEY),
                   ("مجموع بستانکاری مشتریان", -sum((r["balance"] for r in rows if r["balance"] < 0), Decimal(0)), MONEY)])


def _payments(f, direction):
    qs = Payment.objects.filter(status="approved", direction=direction, paid_on__range=(f.start, f.end)).select_related("customer", "counter_account")
    if f.customer:
        qs = qs.filter(customer=f.customer)
    rows = [{"number": p.number, "date": p.paid_on, "party": p.customer.business_name if p.customer else p.counterparty or (p.counter_account.name if p.counter_account else ""),
             "method": p.get_method_display(), "amount": p.amount} for p in qs.order_by("-paid_on", "-id")[:5000]]
    return Report([("number", "شماره", TEXT), ("date", "تاریخ", DATE), ("party", "طرف حساب", TEXT), ("method", "روش", TEXT), ("amount", "مبلغ", MONEY)], rows,
                  [("جمع", sum((r["amount"] for r in rows), Decimal(0)), MONEY), ("تعداد", len(rows), NUMBER)])


@report("receipts", "دریافت‌ها", "reports.finance", "مالی", ("customer",))
def receipts(f):
    return _payments(f, "in")


@report("disbursements", "پرداخت‌ها", "reports.finance", "مالی", ("customer",))
def disbursements(f):
    return _payments(f, "out")


def _checks(f, qs):
    if f.customer:
        qs = qs.filter(customer=f.customer)
    rows = [{"number": c.number, "bank": c.bank, "customer": c.customer.business_name, "due": c.due_date, "status": c.get_status_display(), "amount": c.amount}
            for c in qs.select_related("customer").order_by("due_date")[:5000]]
    return Report([("number", "شماره چک", TEXT), ("bank", "بانک", TEXT), ("customer", "مشتری", TEXT), ("due", "سررسید", DATE), ("status", "وضعیت", TEXT), ("amount", "مبلغ", MONEY)],
                  rows, [("جمع", sum((r["amount"] for r in rows), Decimal(0)), MONEY), ("تعداد", len(rows), NUMBER)])


@report("checks-received", "چک‌های دریافتی", "reports.finance", "مالی", ("customer",))
def checks_received(f):
    return _checks(f, Check.objects.filter(created_at__date__range=(f.start, f.end)))


@report("checks-due", "چک‌های سررسیدشدهٔ وصول‌نشده", "reports.finance", "مالی", ("customer",))
def checks_due(f):
    return _checks(f, Check.objects.filter(due_date__range=(f.start, f.end), due_date__lte=timezone.localdate(), status__in=Check.OUTSTANDING))


@report("checks-cleared", "چک‌های وصول‌شده", "reports.finance", "مالی", ("customer",))
def checks_cleared(f):
    return _checks(f, Check.objects.filter(status="cleared", history__to_status="cleared", history__created_at__date__range=(f.start, f.end)).distinct())


@report("credit-usage", "اعتبار تخصیص‌یافته و مصرف‌شده", "reports.finance", "مالی", ("customer", "customer_type"))
def credit_usage(f):
    rows = []
    for account in _accounts(f).filter(credit_limit__gt=0).order_by("-credit_limit")[:500]:
        s = credit_summary(account.customer)
        rows.append({"name": account.customer.business_name, "limit": s["credit_limit"], "used": s["used_credit"], "available": s["available_credit"]})
    return Report([("name", "مشتری", TEXT), ("limit", "سقف اعتبار", MONEY), ("used", "مصرف‌شده", MONEY), ("available", "باقی‌مانده", MONEY)], rows,
                  [("اعتبار تخصیص‌یافته", sum((r["limit"] for r in rows), Decimal(0)), MONEY), ("اعتبار مصرف‌شده", sum((r["used"] for r in rows), Decimal(0)), MONEY)])


@report("account-statement", "گردش حساب مشتریان", "reports.finance", "مالی", ("customer",))
def account_statement(f):
    qs = FinancialTransaction.objects.filter(journal_entry__date__range=(f.start, f.end)).select_related("account__customer", "journal_entry")
    if f.customer:
        qs = qs.filter(account__customer=f.customer)
    rows = [{"date": t.journal_entry.date, "customer": t.account.customer.business_name, "description": t.description, "debit": t.debit, "credit": t.credit, "balance": t.balance_after}
            for t in qs.order_by("id")[:5000]]
    return Report([("date", "تاریخ", DATE), ("customer", "مشتری", TEXT), ("description", "شرح", TEXT), ("debit", "بدهکار", MONEY), ("credit", "بستانکار", MONEY), ("balance", "مانده", MONEY)],
                  rows, [("جمع بدهکار", sum((r["debit"] for r in rows), Decimal(0)), MONEY), ("جمع بستانکار", sum((r["credit"] for r in rows), Decimal(0)), MONEY)])


# -------------------------------------------------------------- inventory
STOCK_FILTERS = ("brand", "product")


def _stock(f, only=None):
    qs = Inventory.objects.select_related("product__brand", "warehouse").annotate(free=Greatest(F("physical") - F("reserved") - F("safety_stock"), 0))
    if f.product:
        qs = qs.filter(product=f.product)
    if f.brand:
        qs = qs.filter(product__brand=f.brand)
    if only == "out":
        qs = qs.filter(free=0)
    elif only == "low":
        qs = qs.filter(free__gt=0, free__lte=F("low_stock_threshold"))
    elif only == "reserved":
        qs = qs.filter(reserved__gt=0)
    rows = [{"sku": i.product.sku, "name": i.product.name, "brand": i.product.brand.name, "warehouse": i.warehouse.name, "physical": i.physical, "reserved": i.reserved, "available": i.free}
            for i in qs.order_by("product__name")[:10000]]
    return Report([("sku", "کد", TEXT), ("name", "کالا", TEXT), ("brand", "برند", TEXT), ("warehouse", "انبار", TEXT), ("physical", "فیزیکی", NUMBER), ("reserved", "رزرو", NUMBER), ("available", "قابل فروش", NUMBER)],
                  rows, [("تعداد ردیف", len(rows), NUMBER), ("موجودی فیزیکی", sum(r["physical"] for r in rows), NUMBER), ("رزروشده", sum(r["reserved"] for r in rows), NUMBER)])


@report("stock", "موجودی کالا", "reports.inventory", "انبار", STOCK_FILTERS)
def stock(f):
    return _stock(f)


@report("stock-low", "کالاهای کم‌موجود", "reports.inventory", "انبار", STOCK_FILTERS)
def stock_low(f):
    return _stock(f, "low")


@report("stock-out", "کالاهای بدون موجودی", "reports.inventory", "انبار", STOCK_FILTERS)
def stock_out(f):
    return _stock(f, "out")


@report("stock-reserved", "موجودی رزروشده", "reports.inventory", "انبار", STOCK_FILTERS)
def stock_reserved(f):
    return _stock(f, "reserved")


def _movers(f, best):
    qs = Product.objects.filter(status="active")
    if f.brand:
        qs = qs.filter(brand=f.brand)
    sold = Q(order_items__order__status__in=Order.COMMITTED, order_items__order__approved_at__date__range=(f.start, f.end))
    qs = qs.annotate(sold=Coalesce(Sum(F("order_items__quantity") - F("order_items__returned_quantity"), filter=sold), 0, output_field=IntegerField()))
    qs = qs.filter(sold__gt=0).order_by("-sold") if best else qs.order_by("sold", "name")
    rows = [{"sku": p.sku, "name": p.name, "sold": p.sold} for p in qs[:50]]
    return Report([("sku", "کد", TEXT), ("name", "کالا", TEXT), ("sold", "تعداد فروش", NUMBER)], rows, [], {"type": "hbar", "x": "name", "y": "sold"} if best else None)


@report("best-sellers", "کالاهای پرفروش", "reports.inventory", "انبار", ("brand",))
def best_sellers(f):
    return _movers(f, True)


@report("slow-movers", "کالاهای کم‌فروش", "reports.inventory", "انبار", ("brand",))
def slow_movers(f):
    return _movers(f, False)


@report("stock-flow", "گردش ورود و خروج", "reports.inventory", "انبار", STOCK_FILTERS)
def stock_flow(f):
    qs = StockMovement.objects.filter(created_at__date__range=(f.start, f.end)).exclude(movement_type__in=["reserve", "release"])
    if f.product:
        qs = qs.filter(product=f.product)
    if f.brand:
        qs = qs.filter(product__brand=f.brand)
    rows = list(qs.order_by().values("product__sku", "product__name").annotate(
        incoming=Coalesce(Sum("quantity", filter=Q(quantity__gt=0)), 0), outgoing=Coalesce(Sum("quantity", filter=Q(quantity__lt=0)), 0)).order_by("product__name")[:5000])
    for row in rows:
        row["outgoing"] = -row["outgoing"]
    return Report([("product__sku", "کد", TEXT), ("product__name", "کالا", TEXT), ("incoming", "ورود", NUMBER), ("outgoing", "خروج", NUMBER)], rows,
                  [("جمع ورود", sum(r["incoming"] for r in rows), NUMBER), ("جمع خروج", sum(r["outgoing"] for r in rows), NUMBER)])


@report("parsian-discrepancies", "مغایرت موجودی پارسیان و سایت", "reports.inventory", "انبار")
def parsian_discrepancies(f):
    rows = [{"kind": d.get_kind_display(), "code": d.external_code, "name": d.product.name if d.product else d.external_name, "local": d.local_quantity, "remote": d.remote_quantity}
            for d in Discrepancy.objects.filter(is_open=True).select_related("product")[:5000]]
    return Report([("kind", "نوع", TEXT), ("code", "کد پارسیان", TEXT), ("name", "کالا", TEXT), ("local", "سایت", NUMBER), ("remote", "پارسیان", NUMBER)], rows, [("مغایرت باز", len(rows), NUMBER)])


# -------------------------------------------------------------- employees
@report("sales-team", "عملکرد کارمندان فروش", "reports.employees", "کارمندان", ("department",))
def sales_team(f):
    qs = OrderStatusHistory.objects.filter(created_at__date__range=(f.start, f.end), event__in=["approved", "rejected", "shipped"], user__isnull=False)
    if f.department:
        qs = qs.filter(user__employee__department=f.department)
    rows = list(qs.order_by().values("user__full_name", "user__employee__department__name").annotate(
        reviewed=Count("id", filter=Q(event__in=["approved", "rejected"])), approved=Count("id", filter=Q(event="approved")),
        rejected=Count("id", filter=Q(event="rejected")), shipped=Count("id", filter=Q(event="shipped")),
        amount=_sum("order__total", filter=Q(event="approved"))).order_by("-reviewed"))
    return Report([("user__full_name", "کارمند", TEXT), ("user__employee__department__name", "واحد", TEXT), ("reviewed", "بررسی‌شده", NUMBER), ("approved", "تأییدشده", NUMBER),
                   ("rejected", "ردشده", NUMBER), ("shipped", "ارسال‌شده", NUMBER), ("amount", "مبلغ تأییدشده", MONEY)], rows,
                  [("سفارش بررسی‌شده", sum(r["reviewed"] for r in rows), NUMBER)], {"type": "hbar", "x": "user__full_name", "y": "reviewed"})


@report("finance-team", "عملکرد کارمندان مالی", "reports.employees", "کارمندان", ("department",))
def finance_team(f):
    payments = Payment.objects.filter(reviewed_at__date__range=(f.start, f.end), reviewed_by__isnull=False)
    invoices = Invoice.objects.filter(document_type="sales", issued_on__range=(f.start, f.end), created_by__isnull=False)
    if f.department:
        payments = payments.filter(reviewed_by__employee__department=f.department)
        invoices = invoices.filter(created_by__employee__department=f.department)
    people = {}
    for r in payments.order_by().values("reviewed_by", "reviewed_by__full_name").annotate(
            approved=Count("id", filter=Q(status__in=["approved", "reversed"])), rejected=Count("id", filter=Q(status="rejected")), amount=_sum("amount", filter=Q(status="approved"))):
        people[r["reviewed_by"]] = {"name": r["reviewed_by__full_name"], "approved": r["approved"], "rejected": r["rejected"], "amount": r["amount"], "invoices": 0}
    for r in invoices.order_by().values("created_by", "created_by__full_name").annotate(n=Count("id")):
        people.setdefault(r["created_by"], {"name": r["created_by__full_name"], "approved": 0, "rejected": 0, "amount": Decimal(0), "invoices": 0})["invoices"] = r["n"]
    rows = sorted(people.values(), key=lambda r: -(r["approved"] + r["rejected"]))
    return Report([("name", "کارمند", TEXT), ("approved", "پرداخت تأییدشده", NUMBER), ("rejected", "پرداخت ردشده", NUMBER), ("amount", "مبلغ تأییدشده", MONEY), ("invoices", "فاکتور صادرشده", NUMBER)], rows)
