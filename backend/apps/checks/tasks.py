from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from apps.common.jalali import fa, to_jalali
from apps.notifications.services import notify, notify_staff
from apps.system_settings.services import get_setting

from .models import Check


@shared_task
def send_due_reminders():
    """Once per check, a configurable number of days before the due date."""
    limit = timezone.localdate() + timedelta(days=int(get_setting("checks.reminder_days")))
    checks = Check.objects.filter(status__in=Check.OUTSTANDING, reminded_at=None, due_date__lte=limit).select_related("customer__user")
    count = 0
    for check in checks:
        if not Check.objects.filter(pk=check.pk, reminded_at=None).update(reminded_at=timezone.now()):
            continue
        due = fa(to_jalali(check.due_date))
        notify("check_reminder", check.customer.user, {"check_number": check.number, "due_date": due}, link="/portal/checks")
        notify_staff("checks.manage", "سررسید چک", f"چک {check.number} {check.customer.business_name} - {due}", "/admin/finance/checks")
        count += 1
    return count
