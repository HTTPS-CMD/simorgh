"""Iranian bank cards and IBANs: checksums and the bank behind a card prefix."""
import re

from apps.common.text import ascii_digits

# code: (name, card prefixes)
BANKS = {
    "melli": ("بانک ملی ایران", ["603799"]),
    "sepah": ("بانک سپه", ["589210", "627381", "639370", "639599", "636949", "505801"]),
    "mellat": ("بانک ملت", ["610433", "991975"]),
    "tejarat": ("بانک تجارت", ["627353", "585983"]),
    "saderat": ("بانک صادرات ایران", ["603769"]),
    "parsian": ("بانک پارسیان", ["622106", "639194", "627884"]),
    "pasargad": ("بانک پاسارگاد", ["502229", "639347"]),
    "saman": ("بانک سامان", ["621986"]),
    "eghtesad": ("بانک اقتصاد نوین", ["627412"]),
    "keshavarzi": ("بانک کشاورزی", ["603770", "639217"]),
    "maskan": ("بانک مسکن", ["628023"]),
    "refah": ("بانک رفاه کارگران", ["589463"]),
    "ayandeh": ("بانک آینده", ["636214"]),
    "shahr": ("بانک شهر", ["502806", "504706"]),
    "day": ("بانک دی", ["502938"]),
    "sina": ("بانک سینا", ["639346"]),
    "karafarin": ("بانک کارآفرین", ["627488", "502910"]),
    "sarmayeh": ("بانک سرمایه", ["639607"]),
    "postbank": ("پست بانک ایران", ["627760"]),
    "taavon": ("بانک توسعه تعاون", ["502908"]),
    "exportdev": ("بانک توسعه صادرات", ["627648", "207177"]),
    "sanat": ("بانک صنعت و معدن", ["627961"]),
    "gardeshgari": ("بانک گردشگری", ["505416"]),
    "iranzamin": ("بانک ایران زمین", ["505785"]),
    "middleeast": ("بانک خاورمیانه", ["585947"]),
    "mehr": ("بانک مهر ایران", ["606373"]),
    "resalat": ("بانک رسالت", ["504172"]),
    "melal": ("مؤسسه ملل", ["606256"]),
    "noor": ("مؤسسه نور", ["507677"]),
    "other": ("بانک دیگر", []),
}
BANK_CHOICES = [(code, name) for code, (name, _) in BANKS.items()]


def card_digits(value) -> str:
    return re.sub(r"[\s-]", "", ascii_digits(value or ""))


def is_valid_card(value) -> bool:
    digits = card_digits(value)
    if not re.fullmatch(r"\d{16}", digits) or len(set(digits)) == 1:
        return False
    total = 0
    for i, ch in enumerate(digits):
        n = int(ch) * (2 if i % 2 == 0 else 1)
        total += n - 9 if n > 9 else n
    return total % 10 == 0


def detect_bank(card) -> str:
    prefix = card_digits(card)[:6]
    return next((code for code, (_, prefixes) in BANKS.items() if prefix in prefixes), "other")


def clean_iban(value) -> str:
    digits = re.sub(r"[\s-]", "", ascii_digits(value or "")).upper()
    return f"IR{digits}" if re.fullmatch(r"\d{24}", digits) else digits


def is_valid_iban(value) -> bool:
    iban = clean_iban(value)
    if not re.fullmatch(r"IR\d{24}", iban):
        return False
    return int(iban[4:] + "1827" + iban[2:4]) % 97 == 1


def mask_card(value) -> str:
    """Six first and four last digits. A number that the gateway already masked stays as it is."""
    text = ascii_digits(value or "").strip()
    if re.fullmatch(r"\d{12,19}", text):
        return f"{text[:6]}{'*' * (len(text) - 10)}{text[-4:]}"
    return text[:25] if "*" in text or "x" in text.lower() else ("*" * 12 + text[-4:] if text else "")
