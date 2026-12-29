import secrets
from datetime import timedelta

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from apps.audit_logs.middleware import client_ip
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError
from apps.common.text import normalize_mobile

from .models import PasswordResetCode, User, UserSession

MAX_FAILURES = 8
LOCK_SECONDS = 15 * 60
BAD_LOGIN = "شماره موبایل یا رمز عبور درست نیست."


def start_session(request, user):
    login(request, user)
    UserSession.objects.update_or_create(
        session_key=request.session.session_key,
        defaults={"user": user, "ip_address": client_ip(request),
                  "user_agent": request.META.get("HTTP_USER_AGENT", "")[:250]},
    )


def login_user(request, mobile, password):
    mobile = normalize_mobile(mobile)
    key = f"login-fail:{mobile}"
    if cache.get(key, 0) >= MAX_FAILURES:
        raise BusinessError("به‌دلیل تلاش‌های ناموفق، ورود این شماره موقتاً بسته شد. ۱۵ دقیقه بعد دوباره تلاش کنید.", "locked")
    user = authenticate(request, username=mobile, password=password)
    if user is None:
        cache.add(key, 0, LOCK_SECONDS)
        cache.incr(key)
        known = User.objects.filter(mobile=mobile).first()
        audit("auth.login_failed", known, entity="accounts.User", user=known)
        raise BusinessError(BAD_LOGIN, "invalid_credentials")
    cache.delete(key)
    start_session(request, user)
    audit("auth.login", user, user=user)
    return user


def logout_user(request):
    if request.user.is_authenticated:
        audit("auth.logout", request.user, user=request.user)
        UserSession.objects.filter(session_key=request.session.session_key).delete()
    logout(request)


def close_sessions(user, except_key=None):
    sessions = UserSession.objects.filter(user=user).exclude(session_key=except_key or "")
    Session.objects.filter(session_key__in=list(sessions.values_list("session_key", flat=True))).delete()
    sessions.delete()


@transaction.atomic
def set_password(user, password, *, must_change=False, keep_session=None, action="auth.password_changed"):
    validate_password(password, user)
    user.set_password(password)
    user.must_change_password = must_change
    user.save(update_fields=["password", "must_change_password", "updated_at"])
    close_sessions(user, keep_session)
    audit(action, user)


@transaction.atomic
def request_reset_code(mobile):
    """Always silent: the caller must not learn whether the number has an account."""
    from apps.notifications.services import send_one_time_code

    user = User.objects.filter(mobile=normalize_mobile(mobile), is_active=True).first()
    if user is None:
        return
    recent = user.reset_codes.filter(created_at__gt=timezone.now() - timedelta(minutes=2)).exists()
    if recent:
        return
    code = f"{secrets.randbelow(10**6):06d}"
    user.reset_codes.filter(used_at=None).update(used_at=timezone.now())
    PasswordResetCode.objects.create(
        user=user, code_hash=make_password(code), expires_at=timezone.now() + timedelta(minutes=5)
    )
    send_one_time_code(user, code)


def reset_password(mobile, code, password):
    invalid = BusinessError("کد واردشده نادرست یا منقضی است.", "invalid_code")
    with transaction.atomic():
        entry = (
            PasswordResetCode.objects.select_for_update()
            .filter(user__mobile=normalize_mobile(mobile), user__is_active=True, used_at=None, expires_at__gt=timezone.now())
            .order_by("-id").first()
        )
        ok = False
        if entry and entry.attempts < 5:
            ok = check_password(code, entry.code_hash)
            entry.attempts += 1
            if ok:
                set_password(entry.user, password, action="auth.password_reset")
                entry.used_at = timezone.now()
            entry.save()
    if not ok:
        raise invalid
