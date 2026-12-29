"""Persian PDF output with proper shaping and bidi (fpdf2 + HarfBuzz)."""
from pathlib import Path

from django.conf import settings
from django.http import HttpResponse
from fpdf import FPDF

from .colors import brand_colors
from .jalali import fa

FONTS = Path(settings.BASE_DIR) / "assets" / "fonts"
INK, MUTED, LIGHT = (52, 60, 71), (110, 119, 131), (244, 246, 248)


class PersianPDF(FPDF):
    footer_text = ""

    def __init__(self, orientation="P"):
        self.brand = brand_colors()
        super().__init__(orientation=orientation, format="A4")
        self.add_font("Vazir", "", str(FONTS / "Vazirmatn-Regular.ttf"))
        self.add_font("Vazir", "B", str(FONTS / "Vazirmatn-Bold.ttf"))
        self.set_text_shaping(True, direction="rtl", script="arab", language="fa")
        self.set_margins(12, 12, 12)
        self.set_auto_page_break(True, 18)
        self.alias_nb_pages("{nb}")
        self.ink()

    def ink(self, color=INK, size=9, bold=False):
        self.set_text_color(*color)
        self.set_font("Vazir", "B" if bold else "", size)

    def footer(self):
        self.set_y(-13)
        self.ink(MUTED, 7.5)
        self.cell(30, 5, fa(f"صفحه {self.page_no()}"), align="L")
        self.cell(0, 5, self.footer_text, align="R")

    def fit(self, text, width):
        text = str(text)
        if self.get_string_width(text) <= width:
            return text
        while text and self.get_string_width(text + "…") > width:
            text = text[:-1]
        return text + "…"

    def rtl_row(self, cells, widths, height=7, *, aligns=None, fill=None, border="B"):
        """cells and widths are given in reading order (right to left)."""
        x, y = self.w - self.r_margin, self.get_y()
        if y + height > self.page_break_trigger:
            self.add_page()
            y = self.get_y()
        if fill:
            self.set_fill_color(*fill)
        for i, (text, width) in enumerate(zip(cells, widths, strict=True)):
            x -= width
            self.set_xy(x, y)
            self.cell(width, height, self.fit(text, width - 2), border=border, align=(aligns or {}).get(i, "R"), fill=bool(fill))
        self.set_xy(self.l_margin, y + height)

    def table(self, headers, rows, widths, *, aligns=None, height=7, size=8):
        def head():
            self.ink(self.brand.on, size, True)
            self.rtl_row(headers, widths, height + 1, aligns=dict.fromkeys(range(len(headers)), "C"), fill=self.brand.main, border=0)
            self.ink(INK, size)

        self.set_draw_color(218, 223, 229)
        head()
        for row in rows:
            if self.get_y() + height > self.page_break_trigger:
                self.add_page()
                head()
            self.rtl_row(row, widths, height, aligns=aligns)


def pdf_response(content: bytes, filename: str):
    response = HttpResponse(content, content_type="application/pdf")
    response["Content-Disposition"] = f'inline; filename="{filename}.pdf"'
    response["Cache-Control"] = "private, no-store"
    return response
