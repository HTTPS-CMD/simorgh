"""Turns the labels of a supplier's price list into names people can read, and finds the vehicles a part name mentions."""
import re

from apps.common.text import normalize

_LATIN = re.compile(r"[A-Za-z][A-Za-z0-9&.\- ]*")
# Labels whose spelling the rules below cannot repair.
_BRANDS = {
    "برندهای متفرقه": "متفرقه", "برند سوخت اما": "سوخت آما", "برند اذین پارت": "آذین پارت", "برند اذین تنه": "آذین تنه", "برند شوبرت": "شوبرت",
    "برند CROUSEکروز": "کروز", "پایاکلاج(ezam": "پایا کلاچ (عظام)", "سازه پویش /فراکلونezam": "سازه پویش (عظام)", "visiun": "VISIUN",
    "کیت کلاچAHF PRO(ای اچ اف )": "AHF PRO", "شمع دنسو": "دنسو", "کیت کلاچ والئو": "والئو", "لامپ قریب (GHARIB DUST)": "قریب",
    "برند پمپ سوارن (GOLD & SAP)": "پمپ سوارن", "لایت پلاس(لامپ)": "لایت پلاس", "کالای منقضی": "متفرقه", "پایا صنعت psn (ezam)": "پایا صنعت (عظام)",
    "KDKبلبرینگ": "KDK", "برند سنسورNTK": "NTK", "برند بلبرینگ(GSK)": "GSK", "برند ETP اترنال پارت": "اترنال پارت", "برند مستر موتور (master motor)": "مستر موتور",
    "برند BMI شرکتی": "BMI", "برند لنت پارس": "لنت پارس", "برند یاتاقان بوش(IBBC)": "یاتاقان بوش (IBBC)",
}
_BRANDS = {normalize(k): v for k, v in _BRANDS.items()}
_CATEGORIES = [("موتوری", "موتوری و گیربکس"), ("تعلیق", "تعلیق، ترمز و فرمان"), ("بدنه", "بدنه و چراغ"), ("برقی", "برقی"), ("تزیینات", "تزیینات")]
OTHER_CATEGORY = "سایر قطعات"


def brand_name(label: str) -> str:
    """«برند1(REMEX)» → REMEX, «برند گیلان» → گیلان, «نشان پیشرو ezam» → نشان پیشرو (عظام)."""
    text = re.sub(r"\s+", " ", label).strip()
    if normalize(text) in _BRANDS:
        return _BRANDS[normalize(text)]
    if not re.match(r"برند|.*ezam|.*عظام", text, re.I):
        return text
    text = re.sub(r"^برند\s*[\d۰-۹]*\s*\*?\s*", "", text)
    group = bool(re.search("ezam", text, re.I))
    text = re.sub(r"\(?\s*ezam\s*\)?", " ", text, flags=re.I)
    latin = " ".join(m.strip() for m in _LATIN.findall(text)).strip()
    persian = re.sub(r"\s+", " ", re.sub(r"[()*]", " ", _LATIN.sub(" ", text))).replace(" /", "/").replace("/", "، ").strip(" .،")
    if group:
        return f"{persian} (عظام)"
    return f"{persian} ({latin})" if persian and latin else persian or latin or label.strip()


def category_name(label: str) -> str:
    text = normalize(label)
    return next((name for start, name in _CATEGORIES if text.startswith(start)), OTHER_CATEGORY if not text or text.startswith(("سایر", "تبلیغات")) else label.strip())


def _fold(text):
    return " ".join(re.findall(r"\w+", normalize(text).replace("آ", "ا")))


def vehicle_matcher(vehicles):
    """vehicles: (id, keywords). Returns name, brand → ids of the vehicles that are named in the product name as whole words."""
    rules = [(pk, re.compile(r"(?<!\w)(?:" + "|".join(re.escape(w) for w in words) + r")(?!\w)"))
             for pk, keywords in vehicles if (words := [w for w in (_fold(k) for k in re.split("[،,]", keywords)) if w])]

    def find(name, brand=""):
        text, maker = _fold(name), _fold(brand)
        if maker:  # "لنت پارس" is a maker, not a Peugeot Pars.
            text = re.sub(rf"(?<!\w){re.escape(maker)}(?!\w)", " ", text)
        return [pk for pk, rule in rules if rule.search(text)]

    return find
