from datetime import date
from decimal import Decimal

from django.http import Http404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.campaigns.selectors import active_campaigns
from apps.common.excel import xlsx_response
from apps.common.jalali import fa, money_fa, to_jalali
from apps.common.openapi import ROWS
from apps.common.pdf import INK, PersianPDF, pdf_response
from apps.orders.api import PortalMixin
from apps.permissions.services import user_codes
from apps.system_settings.services import get_setting

from .dashboard import portal_dashboard, staff_dashboard
from .registry import MONEY, NUMBER, REPORTS, Filters

REPORT_CODES = tuple(sorted({r["permission"] for r in REPORTS.values()}))


class DashboardView(APIView):
    permission_code = ("orders.view", "finance.view", "inventory.view", "products.view", "customers.view", "settings.manage")

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(staff_dashboard(request.user))


class PortalDashboardView(PortalMixin, APIView):
    @extend_schema(responses=dict)
    def get(self, request):
        return Response(portal_dashboard(self.customer) | {"campaigns": campaign_payload(self.customer)[:4]})


def campaign_payload(customer):
    return [{"id": c.pk, "title": c.title, "description": c.description, "image": c.image.url if c.image else None, "starts_at": c.starts_at, "ends_at": c.ends_at,
             "min_order_amount": str(c.min_order_amount), "scope": c.scope, "brands": [b.pk for b in c.brands.all()], "categories": [x.pk for x in c.categories.all()],
             "scope_labels": [o.name for o in (*c.brands.all(), *c.categories.all(), *list(c.products.all())[:20])],
             "rules": [{"kind": r.kind, "value": str(r.value.normalize().quantize(Decimal(1)) if r.value == int(r.value) else r.value), "min_quantity": r.min_quantity} for r in c.rules.all()]}
            for c in active_campaigns(customer)]


class PortalCampaignsView(PortalMixin, APIView):
    permission_code = "portal.catalog"

    @extend_schema(responses={200: ROWS})
    def get(self, request):
        return Response(campaign_payload(self.customer))


class ReportListView(APIView):
    permission_code = REPORT_CODES

    @extend_schema(responses={200: ROWS})
    def get(self, request):
        codes = user_codes(request.user)
        return Response([{k: r[k] for k in ("key", "title", "group", "filters")} for r in REPORTS.values() if r["permission"] in codes])


def _display(value, kind, unit):
    if value is None:
        return ""
    if kind == MONEY:
        return money_fa(int(value) // 10 if unit == "toman" else value)
    if kind == NUMBER:
        return money_fa(value)
    return fa(to_jalali(value)) if isinstance(value, date) else fa(value)


def _pdf(title, result, filters):
    unit = get_setting("money.display_unit")
    pdf = PersianPDF("L" if len(result.columns) > 5 else "P")
    pdf.footer_text = get_setting("company.name")
    pdf.add_page()
    pdf.ink(pdf.brand.text, 14, True)
    pdf.cell(0, 8, title, align="R")
    pdf.ln(8)
    pdf.ink(INK, 8.5)
    pdf.cell(0, 6, fa(f"از {to_jalali(filters.start)} تا {to_jalali(filters.end)} - مبالغ به {'تومان' if unit == 'toman' else 'ریال'}"), align="R")
    pdf.ln(7)
    for label, value, kind in result.summary:
        pdf.cell(0, 6, f"{label}: {_display(value, kind, unit)}", align="R")
        pdf.ln(6)
    pdf.ln(2)
    weights = [2.4 if kind == "text" else 1.4 for _, _, kind in result.columns]
    scale = (pdf.w - 24) / sum(weights)
    aligns = {i: "L" for i, c in enumerate(result.columns) if c[2] in (MONEY, NUMBER)}
    rows = [[_display(r.get(k), kind, unit) for k, _, kind in result.columns] for r in result.rows[:2000]]
    pdf.table([t for _, t, _ in result.columns], rows, [w * scale for w in weights], aligns=aligns)
    return bytes(pdf.output())


class ReportView(APIView):
    permission_code = REPORT_CODES

    @extend_schema(parameters=[OpenApiParameter(n, OpenApiTypes.STR) for n in
                               ("start", "end", "customer", "customer_type", "brand", "product", "category", "department", "output")], responses=dict)
    def get(self, request, key):
        item = REPORTS.get(key)
        if item is None:
            raise Http404
        if item["permission"] not in user_codes(request.user):
            self.permission_denied(request, message="شما مجوز این گزارش را ندارید.")
        filters = Filters.parse(request.query_params)
        result = item["run"](filters)
        output = request.query_params.get("output")
        if output == "xlsx":
            headers = [t + (" (ریال)" if kind == MONEY else "") for _, t, kind in result.columns]
            return xlsx_response(headers, ([r.get(k) for k, _, _ in result.columns] for r in result.rows), key, item["title"])
        if output == "pdf":
            return pdf_response(_pdf(item["title"], result, filters), key)
        return Response({
            "key": key, "title": item["title"], "start": filters.start, "end": filters.end,
            "columns": [{"key": k, "title": t, "type": kind} for k, t, kind in result.columns],
            "rows": [{k: str(v) if isinstance(v, Decimal) else v for k, v in r.items()} for r in result.rows],
            "summary": [{"title": t, "value": str(v), "type": kind} for t, v, kind in result.summary], "chart": result.chart})
