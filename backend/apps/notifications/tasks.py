from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from .models import SmsMessage
from .services import deliver


@shared_task
def send_sms(message_id):
    deliver(message_id)


@shared_task
def send_pending_sms():
    """Safety net for messages whose task was lost, and for temporary failures."""
    old = timezone.now() - timedelta(minutes=1)
    for pk in SmsMessage.objects.filter(status="pending", updated_at__lt=old).values_list("pk", flat=True)[:200]:
        deliver(pk)
    # A worker died while sending. The result is unknown, so a person decides.
    SmsMessage.objects.filter(status="sending", updated_at__lt=timezone.now() - timedelta(minutes=10)).update(
        status="failed", error="ارسال نیمه‌کاره ماند؛ وضعیت نامشخص است.")
