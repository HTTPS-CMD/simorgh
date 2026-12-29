
import pytest
from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounting.models import BankAccount
from apps.accounts.models import User
from apps.brands.models import Brand
from apps.categories.models import Category
from apps.customers.models import Province
from apps.customers.services import change_registration_status, register_customer
from apps.finance.services import change_credit_limit, ledger_mismatches
from apps.inventory.services import default_warehouse, receive
from apps.permissions.models import Role, UserRole
from apps.permissions.services import set_role_permissions
from apps.pricing.services import set_prices
from apps.products.services import save_product

PASSWORD = "Test-pass-4821"


def client_for(user):
    client = APIClient()
    client.force_login(user)
    return client


class World:
    """Everything a commercial scenario needs, created through the real services."""

    def __init__(self):
        call_command("seed_base", verbosity=0, stdout=open("/dev/null", "w"))
        self.n = 0
        self.admin = self.staff("super_admin")
        self.warehouse = default_warehouse()
        self.bank = BankAccount.objects.create(title="جاری", bank_name="نمونه", show_to_customers=True)
        self.brand = Brand.objects.create(name="برند آزمون", slug="b")
        self.category = Category.objects.create(name="ترمز", slug="c")

    def staff(self, role, **extra):
        self.n += 1
        user = User.objects.create_user(f"0912000{self.n:04d}", PASSWORD, full_name=f"کارمند {role} {self.n}", kind="staff", **extra)
        UserRole.objects.create(user=user, role=Role.objects.get(code=role))
        return user

    def staff_with(self, *codes):
        role = Role.objects.create(code=f"custom{self.n}", name=f"نقش {self.n}", kind="staff")
        set_role_permissions(role, codes)
        return self.staff(role.code)

    def customer(self, kind="retailer", credit=0, approve=True):
        self.n += 1
        customer = register_customer(
            mobile=f"0913000{self.n:04d}", full_name=f"مشتری {self.n}", password=PASSWORD, requested_type=kind, business_name=f"فروشگاه {self.n}",
            activity_type="یدکی", national_id="0499370899", province=Province.objects.get(code="IR-23"), city="تهران", address="نشانی")
        if approve:
            change_registration_status(customer.registration.pk, "approved", user=self.admin, customer_type=kind)
            customer.refresh_from_db()
        if credit:
            change_credit_limit(customer, credit, user=self.admin, reason="آزمون")
        return customer

    def product(self, stock=10, base=1000, retailer=900, technician=950, cost=500, **extra):
        self.n += 1
        fields = {"name": f"کالای {self.n}", "sku": f"SKU-{self.n}", "brand": self.brand, "category": self.category} | extra
        product = save_product(None, **fields)
        set_prices(product, {"base": base, "retailer": retailer, "technician": technician}, user=self.admin)
        if stock:
            receive(product, self.warehouse, stock, user=self.admin, unit_cost=cost)
        return product

    def as_(self, who):
        return client_for(getattr(who, "user", who))


@pytest.fixture
def world(db):
    cache.clear()
    return World()


@pytest.fixture
def book(world):
    """Fails the test when any scenario leaves the customer accounts and the general ledger apart."""
    yield world
    assert ledger_mismatches() == []


def ok(response, status=200):
    assert response.status_code == status, (response.status_code, getattr(response, "data", None))
    return getattr(response, "data", None)


def order(client, *lines, status=201, key=None, **extra):
    body = {"items": [{"product": p.pk, "quantity": q} for p, q in lines]} | extra
    headers = {"HTTP_IDEMPOTENCY_KEY": key} if key else {}
    return ok(client.post("/api/portal/orders/", body, format="json", **headers), status)


def pay(world, customer, order_id, amount, tracking, approver=None):
    payment = ok(world.as_(customer).post("/api/portal/payments/", {
        "method": "card", "amount": amount, "order": order_id, "bank_account": world.bank.pk, "tracking_number": tracking}, format="json"), 201)
    return ok(world.as_(approver or world.admin).post(f"/api/admin/payments/{payment['id']}/approve/", {}, format="json"))


