from decimal import Decimal

import pytest

from apps.common.jalali import fa


@pytest.mark.parametrize("value, text", [
    ("INV-1405-000012", "INV-1405-000012"), ("سفارش ORD-1405-000001 به مبلغ 1,200", "سفارش ORD-1405-000001 به مبلغ ۱,۲۰۰"),
    ("1405/10/08", "۱۴۰۵/۱۰/۰۸"), (12, "۱۲"), (Decimal("9.50"), "۹.۵۰"),
])
def test_persian_digits_leave_codes_alone(value, text):
    assert fa(value) == text
