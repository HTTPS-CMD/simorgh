"""Fills in maker logos and vehicle photos from the freely licensed set in assets/catalog.

Only records without a picture are touched, so an uploaded picture is never replaced. The files go through the same
store as uploads, and administrators can change them in the panel afterwards. Sources: assets/catalog/credits.json.
"""
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand

from apps.common.text import normalize
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file
from apps.vehicles.models import VehicleManufacturer, VehicleModel

LOGOS = {"ایران خودرو": "logo-iran-khodro.png", "سایپا": "logo-saipa.png"}
VEHICLES = {
    "پژو ۲۰۶": "peugeot-206", "پژو پارس": "peugeot-pars", "سمند": "samand", "دنا": "dena", "تارا": "tara", "پراید": "pride", "تیبا": "tiba", "کوییک": "quick",
    "شاهین": "shahin", "تندر ۹۰": "tondar-90", "ساندرو": "sandero", "آریزو ۵": "arrizo-5", "تیگو ۷": "tiggo-7",
}


def _key(name):
    return normalize(name).replace(" ", "")


class Command(BaseCommand):
    help = __doc__

    def handle(self, *args, **options):
        logos = {_key(name): file for name, file in LOGOS.items()}
        photos = {_key(name): f"{file}.jpg" for name, file in VEHICLES.items()}
        done = self._fill(VehicleManufacturer.objects.filter(logo=None), "logo", logos) + self._fill(VehicleModel.objects.filter(image=None), "image", photos)
        self.stdout.write(f"{done} picture(s) added.")

    def _fill(self, records, field, files):
        count = 0
        for record in records:
            if name := files.get(_key(record.name)):
                path = settings.BASE_DIR / "assets" / "catalog" / name
                mime = "image/png" if path.suffix == ".png" else "image/jpeg"
                setattr(record, field, store_file(SimpleUploadedFile(name, path.read_bytes(), mime), FileAttachment.Kind.PUBLIC_IMAGE))
                record.save(update_fields=[field, "updated_at"])
                count += 1
        return count
