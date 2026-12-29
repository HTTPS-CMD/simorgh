from rest_framework.permissions import BasePermission

from .services import is_super_admin, user_codes


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return is_super_admin(request.user)


class HasActionPermission(BasePermission):
    """
    Deny by default. A view declares either
      permission_code = "orders.view"                      (one code for everything)
      permission_map  = {"list": "...", "create": "..."}   (per action or per HTTP method)
    A tuple means any one of the codes is enough.
    """

    message = "شما مجوز انجام این عملیات را ندارید."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        mapping = getattr(view, "permission_map", {})
        action = getattr(view, "action", None) or request.method.lower()
        if request.method == "OPTIONS":
            return True
        code = mapping.get(action)
        if code is None and action in ("retrieve", "export"):
            code = mapping.get("list")
        if code is None and action == "partial_update":
            code = mapping.get("update")
        code = code or mapping.get("*") or getattr(view, "permission_code", None)
        if not code:
            return False
        codes = (code,) if isinstance(code, str) else code
        return bool(user_codes(request.user) & set(codes))
