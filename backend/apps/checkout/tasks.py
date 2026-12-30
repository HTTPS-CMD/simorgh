from celery import shared_task

from .services import process_due


@shared_task
def follow_up_payments():
    process_due()
