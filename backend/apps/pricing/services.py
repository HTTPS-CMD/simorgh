"""The only place where a selling price is calculated."""
from dataclasses import dataclass, field
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.audit_logs.services import audit
from apps.campaigns.models import DiscountRule
from apps.campaigns.selectors import active_campaigns, covers
from apps.common.exceptions import BusinessError
from apps.system_settings.services import get_decimal

from .models import CustomerPrice, PriceHistory, PriceTier, ProductPrice

ZERO = Decimal(0)


@dataclass
class QuoteLine:
    product: object
    quantity: int
    list_price: Decimal
    unit_discount: Decimal = ZERO
    campaign: object = None
    source: str = "tier"

    @property
    def unit_price(self):
        return self.list_price - self.unit_discount

    @property
    def total(self):
        return self.unit_price * self.quantity


@dataclass
class Quote:
    lines: list = field(default_factory=list)
    shipping: Decimal = ZERO
    tax_rate: Decimal = ZERO

    @property
    def subtotal(self):
        return sum((line.list_price * line.quantity for line in self.lines), ZERO)

    @property
    def discount(self):
        return sum((line.unit_discount * line.quantity for line in self.lines), ZERO)

    @property
    def tax(self):
        return tax_amount(self.subtotal - self.discount, self.tax_rate)

    @property
    def total(self):
        return self.subtotal - self.discount + self.tax + self.shipping


def tax_amount(net, rate) -> Decimal:
    return (Decimal(net) * Decimal(rate) / 100).quantize(Decimal(1), ROUND_HALF_UP)


def list_prices(customer, products) -> dict:
    """product id -> (amount, source). Special customer price, then the tier price, then the base price."""
    ids = [p.pk for p in products]
    tier = customer.customer_type
    prices = {}
    for row in ProductPrice.objects.filter(product__in=ids, tier__in=[PriceTier.BASE, tier]):
        if row.tier == tier or row.product_id not in prices:
            prices[row.product_id] = (row.amount, "tier" if row.tier == tier else "base")
    special = CustomerPrice.objects.filter(product__in=ids, customer=customer).filter(
        Q(valid_until=None) | Q(valid_until__gte=timezone.localdate()))
    for row in special:
        prices[row.product_id] = (row.amount, "customer")
    return prices


def _rule_discount(rule, price) -> Decimal:
    if rule.kind == DiscountRule.Kind.PERCENT:
        # Rounded down to whole Tomans so the displayed price is exact in both units.
        amount = (price * rule.value / 100 / 10).quantize(Decimal(1), ROUND_DOWN) * 10
    else:
        amount = rule.value.quantize(Decimal(1), ROUND_DOWN)
    return min(amount, price)


def _best_discount(campaigns, product, quantity, price, subtotal):
    best = (ZERO, None)
    for campaign in campaigns:
        if subtotal < campaign.min_order_amount or not covers(campaign, product):
            continue
        rules = [r for r in campaign.rules.all() if r.min_quantity <= quantity]
        if rules:
            amount = max(_rule_discount(r, price) for r in rules)
            if amount > best[0]:
                best = (amount, campaign)
    return best


def quote(customer, items, *, shipping=None) -> Quote:
    """items: iterable of (product, quantity)."""
    items = list(items)
    prices = list_prices(customer, [p for p, _ in items])
    lines = []
    for product, quantity in items:
        if product.pk not in prices:
            raise BusinessError(f"برای «{product.name}» قیمت تعیین نشده است.", "price_missing")
        amount, source = prices[product.pk]
        lines.append(QuoteLine(product, quantity, amount, source=source))
    result = Quote(lines, get_decimal("sales.default_shipping") if shipping is None else Decimal(shipping),
                   get_decimal("sales.tax_rate"))
    subtotal, campaigns = result.subtotal, list(active_campaigns(customer))
    for line in lines:
        line.unit_discount, line.campaign = _best_discount(campaigns, line.product, line.quantity, line.list_price, subtotal)
    return result


def catalog_prices(customer, products) -> dict:
    """Price information for catalog cards: unit price for one minimum order and the volume tiers."""
    prices, campaigns, result = list_prices(customer, products), list(active_campaigns(customer)), {}
    for product in products:
        if product.pk not in prices:
            result[product.pk] = None
            continue
        amount, _ = prices[product.pk]
        quantity = product.min_order_quantity
        discount, campaign = _best_discount(campaigns, product, quantity, amount, amount * quantity)
        tiers = []
        for c in campaigns:
            if covers(c, product):
                tiers += [{"min_quantity": r.min_quantity, "unit_price": str(amount - _rule_discount(r, amount)), "campaign": c.title}
                          for r in c.rules.all() if r.min_quantity > quantity]
        result[product.pk] = {
            "list_price": str(amount), "unit_price": str(amount - discount), "discount": str(discount),
            "campaign": campaign.title if campaign else None, "tiers": sorted(tiers, key=lambda t: t["min_quantity"]),
        }
    return result


@transaction.atomic
def set_prices(product, prices: dict, *, user, reason=""):
    current = {p.tier: p for p in ProductPrice.objects.select_for_update().filter(product=product)}
    for tier, amount in prices.items():
        old = current.get(tier)
        amount = Decimal(amount) if amount not in (None, "") else None
        if amount is not None and amount < 0:
            raise BusinessError("قیمت نمی‌تواند منفی باشد.")
        if not amount:
            if old is None:
                continue
            old.delete()
            amount = None
        elif old is None:
            ProductPrice.objects.create(product=product, tier=tier, amount=amount)
        elif old.amount != amount:
            ProductPrice.objects.filter(pk=old.pk).update(amount=amount, updated_at=timezone.now())
        else:
            continue
        PriceHistory.objects.create(product=product, tier=tier, old_amount=old.amount if old else None, new_amount=amount,
                                    reason=reason, user=user)
        audit("price.update", product, old={tier: old.amount if old else None}, new={tier: amount}, user=user)


@transaction.atomic
def set_many_prices(prices: dict, *, user, reason=""):
    """{product id: {tier: amount}} for imports. Same rules and history as set_prices, but one audit entry for the whole import."""
    current = {(p.product_id, p.tier): p for p in ProductPrice.objects.select_for_update().filter(product__in=prices)}
    now, create, update, delete, history = timezone.now(), [], [], [], []
    for product, tiers in prices.items():
        for tier, amount in tiers.items():
            old, amount = current.get((product, tier)), Decimal(amount or 0)
            before = old.amount if old else None
            if amount < 0:
                raise BusinessError("قیمت نمی‌تواند منفی باشد.")
            if (before or 0) == amount:
                continue
            if not amount:
                delete.append(old.pk)
            elif old is None:
                create.append(ProductPrice(product_id=product, tier=tier, amount=amount))
            else:
                old.amount, old.updated_at = amount, now
                update.append(old)
            history.append(PriceHistory(product_id=product, tier=tier, old_amount=before, new_amount=amount or None, reason=reason, user=user))
    ProductPrice.objects.filter(pk__in=delete).delete()
    ProductPrice.objects.bulk_create(create, batch_size=2000)
    ProductPrice.objects.bulk_update(update, ["amount", "updated_at"], batch_size=500)
    PriceHistory.objects.bulk_create(history, batch_size=2000)
