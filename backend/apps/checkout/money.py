"""The only place where an amount leaves or enters the site's own unit.

The site keeps every amount in Rial without fractions. PayStar takes Rial too, so the factor is 1; a gateway with
another unit gets its own entry here and nothing else changes.
"""
from decimal import Decimal, InvalidOperation

RIAL_PER_UNIT = {"IRR": 1, "IRT": 10}


def to_gateway(amount, unit="IRR") -> int:
    value = Decimal(amount)
    factor = RIAL_PER_UNIT[unit]
    if value <= 0 or value != value.to_integral_value() or value % factor:
        raise ValueError("amount cannot be expressed in the unit of the gateway")
    return int(value) // factor


def same_amount(received, amount, unit="IRR") -> bool:
    """Compares the number a gateway sent (integer, decimal or text) with the stored Rial amount."""
    if received is None or isinstance(received, bool):
        return False
    try:
        return Decimal(str(received)) * RIAL_PER_UNIT[unit] == Decimal(amount)
    except InvalidOperation:
        return False
