from string import Formatter

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.permissions.catalog import SUPER_ADMIN

from .events import EVENTS
from .models import Notification, NotificationTemplate, SmsMessage
from .providers import SmsError, get_provider

MAX_ATTEMPTS = 4


def _template(event):
    title, body, _ = EVENTS[event]
    return NotificationTemplate.objects.filter(event=event).first() or NotificationTemplate(event=event, title=title, body=body)


def unknown_variables(event, body) -> set:
    try:
        used = {name for _, name, _, _ in Formatter().parse(body) if name is not None}
    except ValueError:
        return {"{"}
    return used - set(EVENTS[event][2])


def notify(event, user, context, *, link="", order=None):
    """Creates the in-app message and queues the SMS in the caller's transaction; sending starts after commit."""
    template = _template(event)
    text = template.body.format_map({k: context.get(k, "") for k in EVENTS[event][2]})
    if template.in_app_enabled:
        Notification.objects.create(user=user, title=template.title, body=text, link=link)
    if template.sms_enabled:
        _queue(user, event, text)


def _queue(user, event, text, sensitive=False):
    from .tasks import send_sms

    message = SmsMessage.objects.create(user=user, mobile=user.mobile, event=event, text=text, is_sensitive=sensitive)
    transaction.on_commit(lambda: send_sms.delay(message.pk))
    return message


def send_one_time_code(user, code):
    _queue(user, "password_reset", f"کد بازیابی سیمرغ: {code}\nاین کد را به کسی ندهید.", sensitive=True)


def notify_staff(permission, title, body, link):
    from django.db.models import Q

    users = User.objects.filter(kind="staff", is_active=True).filter(
        Q(user_roles__role__permissions__code=permission) | Q(direct_permissions__permission__code=permission) | Q(user_roles__role__code=SUPER_ADMIN)
    ).distinct()
    Notification.objects.bulk_create([Notification(user=u, title=title, body=body, link=link) for u in users])


def deliver(message_id):
    """Claims the message first, so two workers never send the same SMS."""
    claimed = SmsMessage.objects.filter(pk=message_id, status="pending").update(status="sending", updated_at=timezone.now())
    if not claimed:
        return None
    message = SmsMessage.objects.get(pk=message_id)
    provider = get_provider()
    if provider is None:
        message.status, message.error = "skipped", "سرویس پیامک فعال یا تنظیم نشده است."
    else:
        message.attempts += 1
        message.provider = provider.name
        try:
            message.provider_message_id = provider.send(message.mobile, message.text, message.pk)
            message.status, message.error, message.sent_at = "sent", "", timezone.now()
        except SmsError as exc:
            message.error = str(exc)[:300]
            message.status = "pending" if exc.retryable and message.attempts < MAX_ATTEMPTS else "failed"
    if message.is_sensitive and message.status != "pending":
        message.text = "(کد یک‌بارمصرف)"  # one-time codes are not kept
    message.save()
    return message


def retry(message):
    from apps.common.exceptions import BusinessError

    from .tasks import send_sms

    if message.is_sensitive:
        raise BusinessError("کد یک‌بارمصرف قابل ارسال مجدد نیست.")
    if not SmsMessage.objects.filter(pk=message.pk, status__in=["failed", "skipped"]).update(status="pending", attempts=0, error=""):
        raise BusinessError("فقط پیامک ناموفق یا ارسال‌نشده قابل ارسال مجدد است.")
    transaction.on_commit(lambda: send_sms.delay(message.pk))


def seed_templates():
    for event, (title, body, _) in EVENTS.items():
        NotificationTemplate.objects.get_or_create(event=event, defaults={"title": title, "body": body})
