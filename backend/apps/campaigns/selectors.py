from django.db.models import Q
from django.utils import timezone

from .models import Campaign


def active_campaigns(customer, at=None):
    at = at or timezone.now()
    return (
        Campaign.objects.filter(is_active=True, starts_at__lte=at)
        .filter(Q(ends_at=None) | Q(ends_at__gt=at))
        .filter(Q(audience="all") | Q(audience=customer.customer_type) | Q(audience="customers", customers=customer))
        .distinct().select_related("image").prefetch_related("rules", "products", "brands", "categories")
    )


def covers(campaign, product) -> bool:
    if campaign.scope == Campaign.Scope.ALL:
        return True
    if campaign.scope == Campaign.Scope.PRODUCTS:
        return product.pk in {p.pk for p in campaign.products.all()}
    if campaign.scope == Campaign.Scope.BRANDS:
        return product.brand_id in {b.pk for b in campaign.brands.all()}
    ids = {c.pk for c in campaign.categories.all()}
    return product.category_id in ids or product.category.parent_id in ids
