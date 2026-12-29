import re

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_LETTERS = str.maketrans({"ي": "ی", "ك": "ک", "ة": "ه", "ۀ": "ه", "أ": "ا", "إ": "ا", "\u200c": " ", "\u200f": "", "\u200e": "", "\ufeff": ""})


def ascii_digits(value) -> str:
    return str(value).translate(_DIGITS)


def normalize(value) -> str:
    """Fold Arabic/Persian variants so search works no matter which keyboard was used."""
    return re.sub(r"\s+", " ", ascii_digits(value or "").translate(_LETTERS)).strip().lower()


def normalize_mobile(value) -> str:
    digits = re.sub(r"\D", "", ascii_digits(value or ""))
    if digits.startswith("0098"):
        digits = digits[4:]
    elif digits.startswith("98") and len(digits) == 12:
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith("9"):
        digits = "0" + digits
    return digits


def is_valid_mobile(value) -> bool:
    return bool(re.fullmatch(r"09\d{9}", value or ""))


def is_valid_national_id(value) -> bool:
    """Iranian 10-digit personal code or 11-digit legal entity identifier."""
    code = ascii_digits(value or "")
    if re.fullmatch(r"\d{10}", code) and len(set(code)) > 1:
        total = sum(int(code[i]) * (10 - i) for i in range(9)) % 11
        return int(code[9]) == (total if total < 2 else 11 - total)
    if re.fullmatch(r"\d{11}", code) and len(set(code)) > 1:
        tens = int(code[9]) + 2
        weights = [29, 27, 23, 19, 17] * 2
        total = sum((tens + int(code[i])) * weights[i] for i in range(10)) % 11
        return int(code[10]) == (0 if total == 10 else total)
    return False
