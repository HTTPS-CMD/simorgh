"""Gives an empty installation the common makers and models, the words that recognise them in a price list, and the main categories.

Existing records keep their names, pictures and words; only what is empty is filled in.
"""
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.categories.models import Category
from apps.common.slugs import unique_slug
from apps.common.text import normalize
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file
from apps.vehicles.models import VehicleManufacturer, VehicleModel

VEHICLES = {  # model, from, to, words in a product name
    "ایران‌خودرو": [("پژو ۲۰۶", 1380, 1402, "206"), ("پژو پارس", 1378, 1403, "پارس"), ("سمند", 1381, 1402, "سمند"), ("دنا", 1394, None, "دنا، دناپلاس"),
                    ("تارا", 1400, None, "تارا")],
    "سایپا": [("پراید", 1372, 1399, "پراید"), ("تیبا", 1388, 1401, "تیبا، تیبا2"), ("کوییک", 1396, None, "کوییک، کوئیک، کویک"), ("شاهین", 1399, None, "شاهین")],
    "پارس‌خودرو": [("تندر ۹۰", 1385, 1397, "تندر، تندر90، ال 90، ال90، L90، L 90"), ("ساندرو", 1393, 1398, "ساندرو")],
    "مدیران خودرو": [("آریزو ۵", 1395, None, "آریزو 5، آریزو5"), ("تیگو ۷", 1396, None, "تیگو 7، تیگو7")],
}
# The groups of apps.products.naming, with the general photo each one may show.
CATEGORIES = {"موتوری و گیربکس": 2, "تعلیق، ترمز و فرمان": 3, "برقی": 5, "بدنه و چراغ": 7, "تزیینات": None, "سایر قطعات": 4}


class Command(BaseCommand):
    help = __doc__

    @transaction.atomic
    def handle(self, *args, **options):
        if not VehicleManufacturer.objects.exists():
            for i, (maker, models) in enumerate(VEHICLES.items()):
                manufacturer = VehicleManufacturer.objects.create(name=maker, slug=unique_slug(VehicleManufacturer, maker), sort_order=i)
                for j, (name, start, end, _) in enumerate(models):
                    VehicleModel.objects.create(manufacturer=manufacturer, brand=maker, name=name, slug=unique_slug(VehicleModel, name), year_from=start, year_to=end, sort_order=j)
        words = {normalize(name): keywords for models in VEHICLES.values() for name, _, _, keywords in models}
        for vehicle in VehicleModel.objects.filter(keywords=""):
            if keywords := words.get(normalize(vehicle.name)):
                vehicle.keywords = keywords
                vehicle.save(update_fields=["keywords", "updated_at"])
        call_command("load_vehicle_images", stdout=self.stdout)
        for i, (name, picture) in enumerate(CATEGORIES.items()):
            category, _ = Category.objects.get_or_create(name=name, parent=None, defaults={"slug": unique_slug(Category, name), "sort_order": i})
            if picture and category.image is None:
                path = settings.BASE_DIR / "assets" / "demo" / f"category-{picture}.jpg"
                category.image = store_file(SimpleUploadedFile(path.name, path.read_bytes(), "image/jpeg"), FileAttachment.Kind.PUBLIC_IMAGE)
                category.save(update_fields=["image", "updated_at"])
        self.stdout.write("The base catalogue is ready.")
