import getpass
import os

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.common.text import is_valid_mobile, normalize_mobile
from apps.permissions.catalog import SUPER_ADMIN
from apps.permissions.models import Role
from apps.permissions.services import assign_access


class Command(BaseCommand):
    help = "Create the first super admin. Reads the password from a prompt or SIMORGH_ADMIN_PASSWORD."

    def add_arguments(self, parser):
        parser.add_argument("--mobile")
        parser.add_argument("--name")

    @transaction.atomic
    def handle(self, *args, **options):
        mobile = normalize_mobile(options["mobile"] or input("Mobile (09xxxxxxxxx): "))
        if not is_valid_mobile(mobile):
            raise CommandError("Invalid mobile number.")
        if User.objects.filter(mobile=mobile).exists():
            raise CommandError("A user with this mobile already exists.")
        name = options["name"] or input("Full name: ")
        password = os.environ.get("SIMORGH_ADMIN_PASSWORD") or getpass.getpass("Password: ")
        user = User(mobile=mobile, full_name=name, kind=User.Kind.STAFF)
        try:
            validate_password(password, user)
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from exc
        user.set_password(password)
        user.save()
        assign_access(user, Role.objects.get(code=SUPER_ADMIN))
        self.stdout.write(self.style.SUCCESS(f"Super admin {mobile} created."))
