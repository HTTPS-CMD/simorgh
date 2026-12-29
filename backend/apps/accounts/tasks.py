from celery import shared_task
from django.contrib.sessions.models import Session
from django.core.management import call_command

from .models import UserSession


@shared_task
def clear_expired_sessions():
    call_command("clearsessions")
    UserSession.objects.exclude(session_key__in=Session.objects.values("session_key")).delete()
