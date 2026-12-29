from datetime import timedelta

from celery import shared_task
from django.db.models import Q
from django.utils import timezone

from .models import IntegrationJob
from .services import STUCK_AFTER, get_config, process_job, sync_inventory


@shared_task
def run_job(job_id):
    process_job(job_id)


@shared_task
def process_due_jobs():
    if not get_config().is_enabled:
        return
    now = timezone.now()
    due = IntegrationJob.objects.filter(Q(status="pending", next_run_at__lte=now) | Q(status="running", started_at__lt=now - STUCK_AFTER))
    for pk in due.order_by("pk").values_list("pk", flat=True)[:100]:
        process_job(pk)


@shared_task
def run_inventory_sync(user_id=None):
    from apps.accounts.models import User

    sync_inventory(trigger="manual", user=User.objects.filter(pk=user_id).first())


@shared_task
def scheduled_inventory_sync():
    config = get_config()
    if not config.is_enabled:
        return
    if config.last_sync_at and config.last_sync_at > timezone.now() - timedelta(minutes=config.sync_interval_minutes):
        return
    sync_inventory(trigger="schedule")
