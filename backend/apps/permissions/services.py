from django.db import transaction

from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError

from .catalog import DEFAULT_ROLES, PERMISSIONS, PORTAL_CODES, STAFF_CODES, SUPER_ADMIN
from .models import Permission, Role, RolePermission, UserPermission, UserRole


def user_codes(user) -> set[str]:
    if not getattr(user, "is_authenticated", False) or not user.is_active:
        return set()
    cached = getattr(user, "_permission_codes", None)
    if cached is None:
        if is_super_admin(user):
            cached = set(STAFF_CODES)
        else:
            cached = set(Permission.objects.filter(roles__user_roles__user=user).values_list("code", flat=True))
            cached |= set(UserPermission.objects.filter(user=user).values_list("permission__code", flat=True))
        user._permission_codes = cached
    return cached


def is_super_admin(user) -> bool:
    if not getattr(user, "is_authenticated", False):
        return False
    if not hasattr(user, "_is_super_admin"):
        user._is_super_admin = UserRole.objects.filter(user=user, role__code=SUPER_ADMIN).exists()
    return user._is_super_admin


def has_permission(user, code: str) -> bool:
    return code in user_codes(user)


@transaction.atomic
def sync_permissions():
    """Keep the catalog in the database up to date; default role grants are only written once."""
    known = set()
    for module, (module_name, codes) in PERMISSIONS.items():
        for code, name in codes.items():
            Permission.objects.update_or_create(
                code=code, defaults={"name": name, "module": module, "module_name": module_name}
            )
            known.add(code)
    Permission.objects.exclude(code__in=known).delete()
    by_code = {p.code: p for p in Permission.objects.all()}
    for code, (name, kind, grants) in DEFAULT_ROLES.items():
        role, created = Role.objects.get_or_create(code=code, defaults={"name": name, "kind": kind, "is_system": True})
        if created or code == SUPER_ADMIN:
            RolePermission.objects.bulk_create(
                [RolePermission(role=role, permission=by_code[c]) for c in sorted(grants)], ignore_conflicts=True
            )


@transaction.atomic
def set_role_permissions(role: Role, codes):
    codes = set(codes)
    if role.code == SUPER_ADMIN:
        raise BusinessError("مجوزهای مدیر کل قابل تغییر نیست.")
    allowed = PORTAL_CODES if role.kind == Role.Kind.CUSTOMER else STAFF_CODES
    if codes - allowed:
        raise BusinessError("برخی مجوزها با نوع این نقش سازگار نیستند.", fields={"permissions": sorted(codes - allowed)})
    old = sorted(role.permissions.values_list("code", flat=True))
    RolePermission.objects.filter(role=role).delete()
    RolePermission.objects.bulk_create(
        [RolePermission(role=role, permission=p) for p in Permission.objects.filter(code__in=codes)]
    )
    audit("role.permissions", role, old={"permissions": old}, new={"permissions": sorted(codes)})


def _guard_last_super_admin(user):
    others = UserRole.objects.select_for_update().filter(role__code=SUPER_ADMIN, user__is_active=True).exclude(user=user)
    if is_super_admin(user) and not others.exists():
        raise BusinessError("حداقل یک مدیر کل فعال باید باقی بماند.")


@transaction.atomic
def assign_access(user, role: Role, extra_codes=(), actor=None):
    extra = set(extra_codes)
    if actor is not None and not is_super_admin(actor):
        # Nobody can hand out more than they hold themselves.
        granted = set(role.permissions.values_list("code", flat=True)) | extra
        if role.code == SUPER_ADMIN or is_super_admin(user) or granted - user_codes(actor) - PORTAL_CODES:
            raise BusinessError("نمی‌توانید دسترسی بالاتر از دسترسی خودتان اعطا کنید.", code="escalation")
    if extra - STAFF_CODES or (extra and role.kind == Role.Kind.CUSTOMER):
        raise BusinessError("مجوز مستقل فقط برای کارمندان قابل تعریف است.")
    if role.code != SUPER_ADMIN:
        _guard_last_super_admin(user)
    old = {"roles": list(user.user_roles.values_list("role__code", flat=True)),
           "extra": sorted(user.direct_permissions.values_list("permission__code", flat=True))}
    UserRole.objects.filter(user=user).delete()
    UserPermission.objects.filter(user=user).delete()
    UserRole.objects.create(user=user, role=role)
    UserPermission.objects.bulk_create(
        [UserPermission(user=user, permission=p) for p in Permission.objects.filter(code__in=extra)]
    )
    for attr in ("_permission_codes", "_is_super_admin"):
        user.__dict__.pop(attr, None)
    audit("user.access", user, old=old, new={"roles": [role.code], "extra": sorted(extra)})


def guard_deactivation(user, actor=None):
    if actor is not None and actor.pk == user.pk:
        raise BusinessError("نمی‌توانید حساب خودتان را غیرفعال کنید.")
    if actor is not None and is_super_admin(user) and not is_super_admin(actor):
        raise BusinessError("فقط مدیر کل می‌تواند حساب مدیر کل را تغییر دهد.")
    _guard_last_super_admin(user)
