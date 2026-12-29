from datetime import date, datetime
from decimal import Decimal
from io import BytesIO

from django.http import HttpResponse
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from .colors import brand_colors
from .jalali import to_jalali

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _cell(value):
    if isinstance(value, bool):
        return "بله" if value else "خیر"
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, datetime):
        return to_jalali(value, with_time=True)
    if isinstance(value, date):
        return to_jalali(value)
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@"):
        return "'" + value  # stops spreadsheet formula injection
    return value


def build_workbook(headers, rows, title="گزارش") -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = title[:31]
    ws.sheet_view.rightToLeft = True
    ws.append(headers)
    brand = brand_colors()
    for cell in ws[1]:
        cell.font = Font(bold=True, color=bytes(brand.on).hex())
        cell.fill = PatternFill("solid", fgColor=bytes(brand.main).hex())
        cell.alignment = Alignment(horizontal="center")
    for row in rows:
        ws.append([_cell(v) for v in row])
    for i, header in enumerate(headers, 1):
        ws.column_dimensions[get_column_letter(i)].width = max(14, min(40, len(str(header)) + 8))
    ws.freeze_panes = "A2"
    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def xlsx_response(headers, rows, filename, title="گزارش"):
    response = HttpResponse(build_workbook(headers, rows, title), content_type=XLSX)
    response["Content-Disposition"] = f'attachment; filename="{filename}.xlsx"'
    return response
