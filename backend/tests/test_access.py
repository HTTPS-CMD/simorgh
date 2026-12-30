"""Every endpoint is called without a session, as a customer and as staff without permissions."""
import re

import pytest
from django.urls import get_resolver

from .conftest import PASSWORD, ok

PUBLIC = ("api/health/", "api/auth/", "api/public/", "api/schema/", "api/docs/", "api/files/")


def endpoints():
    found = []

    def walk(patterns, prefix=""):
        for p in patterns:
            route = prefix + re.sub(r"\(\?P<(\w+)>[^)]*\)", r"<\1>", str(p.pattern)).replace("^", "").replace("$", "").replace("\\Z", "")
            if hasattr(p, "url_patterns"):
                walk(p.url_patterns, route)
            else:
                found.append(route)

    walk(get_resolver().url_patterns)
    urls = {re.sub(r"<[^>]*key[^>]*>", "sales-daily", r) for r in found}
    urls = {re.sub(r"<uuid:[^>]+>", "00000000-0000-4000-8000-000000000000", r) for r in urls}
    urls = {re.sub(r"<[^>]+>", "1", r) for r in urls}
    return sorted(u for u in urls if not u.startswith(PUBLIC))


METHODS = ("get", "post", "put", "patch", "delete")


def test_endpoint_list_is_complete():
    urls = endpoints()
    assert len(urls) > 90
    assert "api/admin/payments/1/approve/" in urls and "api/portal/orders/" in urls


def test_anonymous_gets_401_everywhere(world):
    from rest_framework.test import APIClient

    client = APIClient()
    for url in endpoints():
        for method in METHODS:
            assert getattr(client, method)(f"/{url}", {}, format="json").status_code == 401, (method, url)


@pytest.mark.parametrize("kind", ["credit", "cash"])
def test_customers_never_reach_admin(world, kind):
    client = world.as_(world.customer(kind))
    for url in (u for u in endpoints() if u.startswith("api/admin/")):
        for method in METHODS:
            assert getattr(client, method)(f"/{url}", {}, format="json").status_code == 403, (method, url)


def test_staff_without_permissions_reaches_nothing(world):
    from apps.permissions.models import Role

    Role.objects.create(code="empty", name="بدون مجوز", kind="staff")
    client = world.as_(world.staff("empty"))
    for url in (u for u in endpoints() if u.startswith(("api/admin/", "api/portal/"))):
        for method in METHODS:
            status = getattr(client, method)(f"/{url}", {}, format="json").status_code
            assert status in (403, 404, 405) if "registration" in url else status == 403, (method, url, status)


def test_cash_customer_has_no_finance_pages(world):
    client = world.as_(world.customer("cash"))
    assert client.get("/api/portal/finance/").status_code == 403
    assert client.get("/api/portal/checks/").status_code == 403
    ok(client.get("/api/portal/dashboard/"))


def test_customer_sees_only_own_records(world):
    from .conftest import order

    a, b, product = world.customer(), world.customer(), world.product()
    created = order(world.as_(a), (product, 1))
    stranger = world.as_(b)
    assert stranger.get(f"/api/portal/orders/{created['id']}/").status_code == 404
    assert stranger.post(f"/api/portal/orders/{created['id']}/cancel/", {}, format="json").status_code == 404
    assert ok(stranger.get("/api/portal/orders/"))["count"] == 0


def test_roles_are_editable_and_cannot_be_escalated(world):
    admin = world.as_(world.admin)
    role = ok(admin.post("/api/admin/roles/", {"code": "stock", "name": "انباردار", "permissions": ["inventory.view"]}, format="json"), 201)
    person = world.staff(role["code"])
    client = world.as_(person)
    ok(client.get("/api/admin/inventory/"))
    assert client.post("/api/admin/inventory/adjust/", {}, format="json").status_code == 403
    ok(admin.patch(f"/api/admin/roles/{role['id']}/", {"permissions": ["inventory.view", "inventory.adjust"]}, format="json"))
    assert client.post("/api/admin/inventory/adjust/", {}, format="json").status_code == 400
    hr = world.as_(world.staff_with("employees.manage"))
    from apps.permissions.models import Role

    body = {"mobile": "09125550000", "full_name": "نفوذی", "password": PASSWORD, "role": Role.objects.get(code="super_admin").pk}
    assert hr.post("/api/admin/employees/", body, format="json").status_code in (400, 403)


def test_login_logout_and_csrf(world):
    from rest_framework.test import APIClient

    user = world.staff("sales_employee")
    client = APIClient(enforce_csrf_checks=True)
    ok(client.get("/api/auth/session/"))
    token = client.cookies["simorgh_csrf"].value
    login = {"mobile": user.mobile, "password": PASSWORD}
    ok(client.post("/api/auth/login/", login, format="json", HTTP_X_CSRFTOKEN=token))
    assert client.cookies["simorgh_session"]["httponly"]
    assert client.post("/api/admin/orders/", {}, format="json").status_code == 403  # no CSRF header
    token = client.cookies["simorgh_csrf"].value
    assert client.post("/api/auth/logout/", {}, format="json", HTTP_X_CSRFTOKEN=token).status_code == 204
    assert client.get("/api/admin/orders/").status_code == 401


def test_wrong_password_and_inactive_user(world):
    from rest_framework.test import APIClient

    user = world.staff("sales_employee")
    client = APIClient()
    assert client.post("/api/auth/login/", {"mobile": user.mobile, "password": "nope"}, format="json").status_code in (400, 401)
    user.is_active = False
    user.save()
    assert client.post("/api/auth/login/", {"mobile": user.mobile, "password": PASSWORD}, format="json").status_code in (400, 401)
