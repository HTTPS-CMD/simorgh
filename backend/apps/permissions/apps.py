from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _sync(sender, **kwargs):
    from .services import sync_permissions

    sync_permissions()


class PermissionsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.permissions"
    label = "permissions"

    def ready(self):
        post_migrate.connect(_sync, sender=self)
