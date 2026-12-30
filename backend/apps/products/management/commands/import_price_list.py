"""Imports a supplier's price list from the command line. Same checks and result as the import page of the panel."""
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User
from apps.brands.models import Brand
from apps.common.exceptions import BusinessError
from apps.common.slugs import unique_slug
from apps.products import importing


class Command(BaseCommand):
    help = __doc__

    def add_arguments(self, parser):
        parser.add_argument("file")
        parser.add_argument("--brand", help="Brand of every row, for a file without a brand column. Created when it does not exist.")
        parser.add_argument("--unit", choices=["toman", "rial"], default="toman", help="Money unit of the prices in the file.")
        parser.add_argument("--user", help="Mobile number of the staff member the import is recorded for. Without it, a system account nobody can sign in to.")

    @staticmethod
    def system_user():
        user, created = User.objects.get_or_create(mobile="00000000000", defaults={"full_name": "راه‌اندازی سامانه", "kind": User.Kind.STAFF, "is_active": False})
        if created:
            user.set_unusable_password()
            user.save(update_fields=["password"])
        return user

    def handle(self, *args, file, brand, user, unit, **options):
        path, staff = Path(file), User.objects.filter(mobile=user, kind="staff").first() if user else self.system_user()
        if not path.is_file():
            raise CommandError("File not found.")
        if staff is None:
            raise CommandError("No staff member has this mobile number.")
        if brand:
            brand = Brand.objects.filter(name=brand).first() or Brand.objects.create(name=brand, slug=unique_slug(Brand, brand))
        try:
            batch = importing.preview(SimpleUploadedFile(path.name, path.read_bytes()), staff, brand=brand, create_missing=True, unit=unit)
            for row in [r for r in batch.rows if r["action"] == "error"][:20]:
                self.stderr.write(f"row {row['row']}: {'; '.join(row['errors'])}")
            batch = importing.commit(batch.pk, staff, with_prices=True)
        except BusinessError as error:
            raise CommandError(str(error.detail if hasattr(error, "detail") else error)) from None
        self.stdout.write(self.style.SUCCESS("total {total}, new {create}, updated {update}, skipped {error}".format(**batch.summary)))
