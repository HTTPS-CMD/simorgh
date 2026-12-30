"""Draws the brand files from one source: `backend/.venv/bin/python docs/brand/build.py`.

Writes the SVG files of frontend/public/brand, the paths of the site (frontend/src/lib/brand.ts) and of the PDF invoice
(backend/apps/invoices/mark.py). The words are outlines, so the logo looks the same without the font.
"""
import math
from pathlib import Path

import uharfbuzz as hb

ROOT = Path(__file__).resolve().parents[2]
NAVY, ORANGE = "#020c79", "#ff7c01"


def nut(x, y, r):
    return "M" + "L".join(f"{x + r * math.cos(math.radians(60 * i)):.2f} {y + r * math.sin(math.radians(60 * i)):.2f}" for i in range(6)) + "Z"


# Simorgh as an open-end spanner: the jaw is the beak, a hexagon nut is the eye, three feathers are the crest.
OUTLINE = "M4 27C5.5 15 15 7 26.5 7C38 7 46.5 15.5 46.5 26C46.5 38 36.5 42 36.5 52V61H22.5V52C22.5 48.5 23 46 23.8 43.8C17.5 43 12 39.5 9.5 34H21L26 28.5L21 23H11C8.2 23 5.8 24.5 4 27Z"
CREST = "M43 9C50 9 56.5 6 60.5 1C62.5 10 57.5 17.5 49.2 18.7C47.8 15 45.7 11.7 43 9ZM50.3 22.5C55.3 22.3 60 20 63 16C64 24.5 58.5 31.5 50 32.5C50.6 29.2 50.7 25.8 50.3 22.5ZM48.7 36.5C52.8 35.7 56.5 33.6 59 30.5C60 39 53 45.5 42 48C42.7 44 46.7 40.8 48.7 36.5Z"
HEAD = OUTLINE + nut(32, 17.8, 3.6)
# For 16 pixels: a bigger eye and two broad feathers.
HEAD_SMALL = OUTLINE + nut(32, 17.5, 4.8)
CREST_SMALL = "M43.500 9C51 9 57 6 61 1C64 14 58 22.500 50.300 23.500C49.500 18 47 12.500 43.500 9ZM50.800 28.500C56 27.500 60 25 63 21C65 35 57 44 43 47C46.500 42 50.500 36.500 50.800 28.500Z".replace(".500", ".5").replace(".300", ".3").replace(".800", ".8")


def words(text, font_file, size, right, baseline):
    """Outlines of one line whose right edge is at `right`. Returns the path and its width."""
    font = hb.Font(hb.Face(hb.Blob.from_file_path(str(ROOT / "backend/assets/fonts" / font_file))))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    k = size / font.face.upem
    width = sum(p.x_advance for p in buf.glyph_positions) * k
    x, out = right - width, []
    n = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = []
        at = lambda *c: " ".join(n(x + (pos.x_offset + v) * k if i % 2 == 0 else baseline - (pos.y_offset + v) * k) for i, v in enumerate(c))
        funcs = hb.DrawFuncs()
        funcs.set_move_to_func(lambda a, b, *_: pen.append("M" + at(a, b)))
        funcs.set_line_to_func(lambda a, b, *_: pen.append("L" + at(a, b)))
        funcs.set_quadratic_to_func(lambda a, b, c, e, *_: pen.append("Q" + at(a, b, c, e)))
        funcs.set_cubic_to_func(lambda a, b, c, e, f, g, *_: pen.append("C" + at(a, b, c, e, f, g)))
        funcs.set_close_path_func(lambda *_: pen.append("Z"))
        font.draw_glyph(info.codepoint, funcs)
        out += pen
        x += pos.x_advance * k
    return "".join(out), width


big, wide = words("پارت سیمرغ", "Vazirmatn-Bold.ttf", 31, 0, 0)
WIDTH = math.ceil(wide) + 2
BIG, _ = words("پارت سیمرغ", "Vazirmatn-Bold.ttf", 31, WIDTH - 1, 47)
TOP, _ = words("ایرانیان", "Vazirmatn-Bold.ttf", 13.5, WIDTH - 1, 15)


def svg(width, body, x=0):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} 0 {width} 64" role="img"><title>ایرانیان پارت سیمرغ</title>{body}</svg>\n'


def mark(a, b, dx=0):
    move = f' transform="translate({dx} 0)"' if dx else ""
    return f'<g{move}><path fill="{a}" fill-rule="evenodd" d="{HEAD}"/><path fill="{b}" d="{CREST}"/></g>'


def lockup(a, b):
    return svg(WIDTH + 12 + 64, f'<path fill="{a}" d="{TOP}{BIG}"/>' + mark(a, b, WIDTH + 12))


out = ROOT / "frontend/public/brand"
for name, text in {
    "logo.svg": lockup(NAVY, ORANGE), "logo-on-dark.svg": lockup("#fff", ORANGE), "logo-mono.svg": lockup("#000", "#000"),
    "mark.svg": svg(64, mark(NAVY, ORANGE)), "mark-on-dark.svg": svg(64, mark("#fff", ORANGE)), "mark-mono.svg": svg(64, mark("#000", "#000")),
}.items():
    (out / name).write_text(text)
(ROOT / "frontend/src/lib/brand.ts").write_text(f'''/** Written by docs/brand/build.py. Change the drawing there. */
export const BRAND_NAME = "ایرانیان پارت سیمرغ";
export const HEAD = "{HEAD}";
export const CREST = "{CREST}";
/** For very small sizes: a bigger eye and two broad feathers. */
export const HEAD_SMALL = "{HEAD_SMALL}";
export const CREST_SMALL = "{CREST_SMALL}";
export const WORDS_WIDTH = {WIDTH};
export const WORDS = "{TOP}{BIG}";
''')
(ROOT / "backend/apps/invoices/mark.py").write_text(f'''"""Written by docs/brand/build.py. Change the drawing there."""


def mark_svg(ink, accent) -> bytes:
    head = "{HEAD}"
    crest = "{CREST}"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="{{ink}}" fill-rule="evenodd" d="{{head}}"/>'
            f'<path fill="{{accent}}" d="{{crest}}"/></svg>').encode()
''')
