from .models import CustomerProfile


def get_customer(user):
    if not getattr(user, "is_authenticated", False):
        return None
    return CustomerProfile.objects.select_related("user").filter(user=user).first()


def approved_customer(user):
    customer = get_customer(user)
    return customer if customer and customer.is_approved else None


def customer_summary(user):
    customer = CustomerProfile.objects.select_related("registration").filter(user=user).first()
    if customer is None:
        return None
    registration = getattr(customer, "registration", None)
    return {
        "id": customer.pk, "code": customer.code, "business_name": customer.business_name,
        "customer_type": customer.customer_type or None, "status": customer.status,
        "registration_status": registration.status if registration else None,
    }
