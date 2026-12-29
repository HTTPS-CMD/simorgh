import re
from decimal import Decimal, InvalidOperation
from io import BytesIO
from pathlib import Path

from django.conf import settings as dj_settings
from django.core.files.base import ContentFile
from django.db import transaction
from PIL import Image, ImageOps, UnidentifiedImageError

from apps.audit_logs.services import audit
from apps.common.crypto import decrypt, encrypt
from apps.common.exceptions import BusinessError

from .models import FileAttachment, SystemSetting
from .registry import CLEANERS, SETTINGS

Image.MAX_IMAGE_PIXELS = 50_000_000
MAX_SIDE = 2400


def get_setting(key):
    _, _, kind, default, _ = SETTINGS[key]
    row = SystemSetting.objects.filter(key=key).first()
    if row is None:
        return default
    return decrypt(row.encrypted_value) if kind == "secret" else row.value


def get_decimal(key) -> Decimal:
    return Decimal(str(get_setting(key) or 0))


def theme() -> dict:
    """The colours an administrator chose, without the ones left as they are."""
    rows = SystemSetting.objects.filter(key__startswith="theme.")
    return {r.key[6:]: r.value for r in rows if r.value and r.key in SETTINGS}


def all_settings(public_only=False) -> dict:
    rows = {r.key: r for r in SystemSetting.objects.all()}
    result = {}
    for key, (_, _, kind, default, public) in SETTINGS.items():
        if public_only and not public:
            continue
        row = rows.get(key)
        if kind == "secret":
            result[key] = {"is_set": bool(row and row.encrypted_value)}
        else:
            result[key] = row.value if row else default
    return result


def _validate(key, value):
    value = _validate_type(key, value)
    if clean := CLEANERS.get(key):
        try:
            value = clean(value)
        except ValueError:
            raise _bad_value(key) from None
    return value


def _bad_value(key):
    return BusinessError(f"مقدار «{SETTINGS[key][1]}» معتبر نیست.", fields={key: ["مقدار معتبر نیست."]})


def _validate_type(key, value):
    kind = SETTINGS[key][2]
    bad = _bad_value(key)
    if kind == "boolean":
        if not isinstance(value, bool):
            raise bad
    elif kind in ("decimal", "integer"):
        try:
            number = Decimal(str(value))
        except InvalidOperation:
            raise bad from None
        if not number.is_finite() or number < 0 or (key == "sales.tax_rate" and number > 100):
            raise bad
        return int(number) if kind == "integer" else str(number)
    elif kind.startswith("choice:"):
        if value not in [c.split("|")[0] for c in kind[7:].split(",")]:
            raise bad
    elif kind == "image":
        if value and not FileAttachment.objects.filter(pk=value, kind=FileAttachment.Kind.PUBLIC_IMAGE).exists():
            raise bad
        return value or None
    elif kind == "color":
        # Written into a style sheet, so nothing but a plain hex code gets through.
        digits = value.strip().lstrip("#").lower() if isinstance(value, str) else None
        if digits is None or not re.fullmatch(r"([0-9a-f]{3}|[0-9a-f]{6})?", digits):
            raise bad
        return "#" + (digits if len(digits) == 6 else "".join(c * 2 for c in digits)) if digits else ""
    elif kind == "provinces":
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise bad
    elif not isinstance(value, str) or len(value) > 5000:
        raise bad
    return value


@transaction.atomic
def update_settings(values: dict, groups=None):
    """`groups` limits a caller to the settings its permission covers."""
    for key, value in values.items():
        if key not in SETTINGS or (groups is not None and SETTINGS[key][0] not in groups):
            raise BusinessError("تنظیم ناشناخته است.", fields={key: ["ناشناخته"]})
        value = _validate(key, value)
        secret = SETTINGS[key][2] == "secret"
        if secret and not value:
            continue  # an empty secret keeps the stored one
        old = None if secret else get_setting(key)
        defaults = {"encrypted_value": encrypt(value), "value": None} if secret else {"value": value}
        row, _ = SystemSetting.objects.update_or_create(key=key, defaults=defaults)
        audit("settings.update", row, summary=key, old={"value": "***" if secret else old},
              new={"value": "*** (تغییر کرد)" if secret else value})


_IMAGE_FORMATS = {"JPEG": (".jpg", "image/jpeg"), "PNG": (".png", "image/png"), "WEBP": (".webp", "image/webp")}


def store_file(upload, kind, owner=None, user=None) -> FileAttachment:
    """Trusts neither the name nor the declared type. Images are re-encoded, which drops metadata and payloads."""
    if upload.size > dj_settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise BusinessError(f"حجم فایل نباید بیشتر از {dj_settings.MAX_UPLOAD_MB} مگابایت باشد.")
    raw = upload.read()
    if raw[:5] == b"%PDF-" and kind != FileAttachment.Kind.PUBLIC_IMAGE:
        ext, mime, content = ".pdf", "application/pdf", raw
    else:
        try:
            image = Image.open(BytesIO(raw), formats=list(_IMAGE_FORMATS))
            fmt = image.format
            if fmt not in _IMAGE_FORMATS:
                raise UnidentifiedImageError
            image.load()
            image = ImageOps.exif_transpose(image)
            image.thumbnail((MAX_SIDE, MAX_SIDE))
            if fmt == "JPEG" and image.mode != "RGB":
                image = image.convert("RGB")
            out = BytesIO()
            image.save(out, fmt, **({"quality": 88} if fmt != "PNG" else {"optimize": True}))
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
            allowed = "JPG، PNG یا WebP" + ("" if kind == FileAttachment.Kind.PUBLIC_IMAGE else " یا PDF")
            raise BusinessError(f"فایل معتبر نیست. فقط {allowed} پذیرفته می‌شود.") from None
        ext, mime = _IMAGE_FORMATS[fmt]
        content = out.getvalue()
    item = FileAttachment(kind=kind, extension=ext, original_name=Path(upload.name).name[:200], mime_type=mime,
                          size=len(content), owner=owner, uploaded_by=user)
    item.file.save("f" + ext, ContentFile(content), save=False)
    item.save()
    return item
