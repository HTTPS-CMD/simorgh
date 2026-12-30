from io import BytesIO

from apps.common.jalali import fa, money_fa, to_jalali
from apps.common.pdf import INK, LIGHT, MUTED, PersianPDF
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import get_setting

from .mark import mark_svg
from .models import Invoice


def _money(value, unit):
    return money_fa(int(value) // 10 if unit == "toman" else value)


def _party(pdf, title, rows, x, y, width):
    pdf.set_xy(x, y)
    pdf.ink(pdf.brand.text, 9, True)
    pdf.cell(width, 6, title, align="R")
    for i, text in enumerate(t for t in rows if t):
        pdf.set_xy(x, y + 7 + i * 5.2)
        pdf.ink(INK, 8)
        pdf.cell(width, 5, pdf.fit(text, width - 2), align="R")


def render_invoice(invoice) -> bytes:
    unit = get_setting("money.display_unit")
    unit_name = "تومان" if unit == "toman" else "ریال"
    company, customer = invoice.company, invoice.customer_data
    pdf = PersianPDF()
    pdf.set_title(invoice.number)
    pdf.footer_text = f"{company.get('name', '')}   {fa(invoice.number)}"
    pdf.add_page()

    pdf.set_fill_color(*pdf.brand.main)
    pdf.rect(0, 0, pdf.w, 27, "F")
    pdf.set_fill_color(*pdf.brand.accent)
    pdf.rect(0, 27, pdf.w, 1.2, "F")
    right = 12
    logo = FileAttachment.objects.filter(pk=company["logo"]).first() if company.get("logo") else None
    if logo:
        with logo.file.open("rb") as handle:
            pdf.image(BytesIO(handle.read()), x=pdf.w - 12 - 17, y=5, w=17, h=17, keep_aspect_ratio=True)
        right = 32
    else:
        pdf.image(BytesIO(mark_svg(*("#" + bytes(c).hex() for c in (pdf.brand.on, pdf.brand.accent)))), x=pdf.w - 12 - 16, y=5.5, w=16, h=16)
        right = 31
    pdf.set_xy(12, 6)
    pdf.ink(pdf.brand.on, 15, True)
    pdf.cell(pdf.w - 12 - right, 8, company.get("legal_name") or company.get("name", ""), align="R")
    pdf.set_xy(12, 15)
    pdf.ink(pdf.brand.on_soft, 8.5)
    pdf.cell(pdf.w - 12 - right, 6, "بازرگانی و توزیع قطعات خودرو", align="R")
    pdf.set_xy(12, 6)
    pdf.ink(pdf.brand.on, 13, True)
    pdf.cell(70, 8, invoice.get_document_type_display(), align="L")
    pdf.set_xy(12, 15)
    pdf.ink(pdf.brand.on_soft, 8.5)
    pdf.cell(90, 6, fa(f"تاریخ {to_jalali(invoice.issued_on)}"), align="L")

    pdf.set_y(33)
    pdf.ink(INK, 8.5)
    refs = [("شماره سند", fa(invoice.number)), ("سفارش", fa(invoice.order.number) if invoice.order_id else ""),
            ("بابت سند", fa(invoice.original.number) if invoice.original_id else ""),
            ("پرداخت", fa(invoice.payment.number) if invoice.payment_id else "")]
    refs = [r for r in refs if r[1]]
    width = (pdf.w - 24) / len(refs)
    pdf.rtl_row([f"{a}: {b}" for a, b in refs], [width] * len(refs), 8, fill=LIGHT, border=0)

    y, half = pdf.get_y() + 4, (pdf.w - 30) / 2
    _party(pdf, "فروشنده", [
        company.get("legal_name") or company.get("name"),
        fa("  ".join(f"{label}: {company[k]}" for k, label in (("national_id", "شناسه ملی"), ("economic_code", "کد اقتصادی")) if company.get(k))),
        fa(company.get("address") or ""), fa(f"تلفن: {company['phone']}") if company.get("phone") else "",
    ], 12 + half + 6, y, half)
    _party(pdf, "خریدار", [
        f"{customer.get('business_name', '')} - {customer.get('name', '')}", fa(f"کد مشتری: {customer.get('code', '')}   کد/شناسه ملی: {customer.get('national_id', '')}"),
        fa(f"{customer.get('province', '')}، {customer.get('city', '')}، {customer.get('address', '')}"), fa(f"تلفن: {customer.get('mobile', '')}"),
    ], 12, y, half)
    pdf.set_y(y + 31)

    items = list(invoice.items.all())
    if items:
        rows = [[fa(n), i.name, fa(i.sku), f"{fa(i.quantity)} {i.unit}", _money(i.list_price, unit), _money(i.unit_discount, unit), _money(i.unit_price, unit),
                 _money(i.line_total, unit)] for n, i in enumerate(items, 1)]
        pdf.table(["ردیف", "شرح کالا", "کد کالا", "تعداد", "قیمت واحد", "تخفیف واحد", "قیمت نهایی", "مبلغ کل"], rows,
                  [10, 55, 25, 17, 20, 17, 20, 22], aligns={0: "C", 2: "C", 3: "C", 4: "L", 5: "L", 6: "L", 7: "L"})

    if invoice.document_type == Invoice.Type.RECEIPT:
        totals = [(f"مبلغ دریافت‌شده ({unit_name})", invoice.total, True)]
    else:
        totals = [("جمع کالاها", invoice.subtotal, False)]
        if invoice.discount_total:
            totals.append(("تخفیف", invoice.discount_total, False))
        if invoice.tax_total:
            totals.append((f"مالیات ({fa(f'{invoice.tax_rate:f}'.rstrip('0').rstrip('.'))}٪)", invoice.tax_total, False))
        if invoice.shipping_cost:
            totals.append(("هزینه حمل", invoice.shipping_cost, False))
        totals.append((f"مبلغ کل ({unit_name})", invoice.total, True))
        if invoice.document_type in (Invoice.Type.SALES, Invoice.Type.PROFORMA):
            totals += [("پرداخت‌شده تا زمان صدور", invoice.paid_at_issue, False), ("مانده در زمان صدور", max(0, invoice.total - invoice.paid_at_issue), False)]
    if pdf.get_y() + 8 * len(totals) + 40 > pdf.page_break_trigger:
        pdf.add_page()
    pdf.ln(3)
    for label, value, strong in totals:
        y = pdf.get_y()
        pdf.ink(pdf.brand.text if strong else INK, 9.5 if strong else 8.5, strong)
        if strong:
            pdf.set_fill_color(*LIGHT)
            pdf.rect(12, y, 82, 7.5, "F")
        pdf.set_xy(12, y)
        pdf.cell(34, 7.5, _money(value, unit), align="L")
        pdf.set_xy(46, y)
        pdf.cell(48, 7.5, label, align="R")
        pdf.set_y(y + 7.5)

    for text in (invoice.note, company.get("footer")):
        if text:
            pdf.ln(3)
            pdf.ink(MUTED, 8)
            pdf.multi_cell(0, 5, fa(text), align="R")
    if invoice.document_type == Invoice.Type.PROFORMA:
        pdf.ln(3)
        pdf.ink(MUTED, 8)
        pdf.cell(0, 5, "این پیش‌فاکتور سند قطعی فروش نیست.", align="R")
        pdf.ln(5)
    pdf.ln(10)
    pdf.ink(INK, 8.5)
    pdf.rtl_row(["مهر و امضای فروشنده", "امضای خریدار"], [(pdf.w - 24) / 2] * 2, 8, aligns={0: "C", 1: "C"}, border=0)
    return bytes(pdf.output())
