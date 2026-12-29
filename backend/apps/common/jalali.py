from datetime import date, datetime, timedelta

import jdatetime
from django.utils import timezone

FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]


def fa(value) -> str:
    return str(value).translate(FA_DIGITS)


def _local_date(value) -> date:
    if isinstance(value, datetime):
        return timezone.localtime(value).date() if timezone.is_aware(value) else value.date()
    return value


def to_jalali(value, with_time=False) -> str:
    if not value:
        return ""
    j = jdatetime.date.fromgregorian(date=_local_date(value))
    text = f"{j.year:04d}/{j.month:02d}/{j.day:02d}"
    if with_time and isinstance(value, datetime):
        text += " " + timezone.localtime(value).strftime("%H:%M")
    return text


def jalali_year(value=None) -> int:
    return jdatetime.date.fromgregorian(date=_local_date(value or timezone.now())).year


def jalali_month_key(value) -> str:
    j = jdatetime.date.fromgregorian(date=_local_date(value))
    return f"{j.year:04d}/{j.month:02d}"


def jalali_year_range(year: int) -> tuple[date, date]:
    start = jdatetime.date(year, 1, 1).togregorian()
    end = jdatetime.date(year + 1, 1, 1).togregorian() - timedelta(days=1)
    return start, end


def money_fa(value) -> str:
    return fa(f"{int(value or 0):,}").replace(",", "٬")
