from django.contrib.auth.password_validation import validate_password
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.services import close_sessions, set_password
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError
from apps.permissions.models import Role
from apps.permissions.services import assign_access, guard_deactivation, is_super_admin

from .models import Employee


def _check_role(role):
    if role.kind != Role.Kind.STAFF:
        raise BusinessError("برای کارمند باید نقش کارمندی انتخاب شود.")


@transaction.atomic
def create_employee(*, actor, mobile, full_name, password, role, email="", extra_permissions=(), **profile):
    _check_role(role)
    if User.objects.filter(mobile=mobile).exists():
        raise BusinessError("این شماره موبایل قبلاً ثبت شده است.", fields={"mobile": ["تکراری است."]})
    user = User(mobile=mobile, full_name=full_name, email=email, kind=User.Kind.STAFF, must_change_password=True)
    validate_password(password, user)
    user.set_password(password)
    user.save()
    employee = Employee.objects.create(user=user, **profile)
    assign_access(user, role, extra_permissions, actor=actor)
    audit("employee.create", employee, new={"mobile": mobile, "full_name": full_name, "role": role.code})
    return employee


@transaction.atomic
def update_employee(employee, *, actor, role=None, extra_permissions=None, full_name=None, email=None, is_active=None, **profile):
    user = employee.user
    old = {"full_name": user.full_name, "email": user.email, "is_active": user.is_active, "department": employee.department_id,
           "job_title": employee.job_title, "personnel_code": employee.personnel_code}
    if is_super_admin(user) and not is_super_admin(actor):
        raise BusinessError("فقط مدیر کل می‌تواند حساب مدیر کل را تغییر دهد.")
    if is_active is False and user.is_active:
        guard_deactivation(user, actor)
        close_sessions(user)
    if full_name is not None:
        user.full_name = full_name
    if email is not None:
        user.email = email
    if is_active is not None:
        user.is_active = is_active
    user.save()
    for field, value in profile.items():
        setattr(employee, field, value)
    employee.save()
    if role is not None or extra_permissions is not None:
        role = role or user.user_roles.select_related("role").get().role
        _check_role(role)
        if extra_permissions is None:
            extra_permissions = list(user.direct_permissions.values_list("permission__code", flat=True))
        assign_access(user, role, extra_permissions, actor=actor)
    audit("employee.update", employee, old=old, new={
        "full_name": user.full_name, "email": user.email, "is_active": user.is_active, "department": employee.department_id,
        "job_title": employee.job_title, "personnel_code": employee.personnel_code})
    return employee


def reset_employee_password(employee, password, actor):
    if is_super_admin(employee.user) and not is_super_admin(actor):
        raise BusinessError("فقط مدیر کل می‌تواند رمز مدیر کل را تغییر دهد.")
    set_password(employee.user, password, must_change=True, action="auth.password_reset_by_admin")
