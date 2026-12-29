"""Brand colours for printed documents. They follow the colours chosen in the panel."""
from typing import NamedTuple

WHITE, DARK = (255, 255, 255), (17, 17, 17)


class Brand(NamedTuple):
    main: tuple
    accent: tuple
    on: tuple  # ink on the main colour
    on_soft: tuple
    text: tuple  # the main colour, dark enough for white paper


def _light(color):
    r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (v / 255 for v in color))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _mix(a, b, share):
    return tuple(round(x + (y - x) * share) for x, y in zip(a, b, strict=True))


def brand_colors() -> Brand:
    from apps.system_settings.services import theme  # settings import common

    chosen = theme()
    main, accent = (tuple(bytes.fromhex(chosen.get(key, default)[1:])) for key, default in (("brand", "#020c79"), ("accent", "#ff7c01")))
    on, text = WHITE if _light(main) < 0.183 else DARK, main
    while _light(text) > 0.183:  # 4.5 to 1 on white
        text = _mix(text, (0, 0, 0), 0.1)
    return Brand(main, accent, on, _mix(on, main, 0.2), text)
