from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounting.services import seed_accounts
from apps.customers.models import Province
from apps.employees.models import Department
from apps.inventory.models import Warehouse
from apps.notifications.services import seed_templates
from apps.permissions.services import sync_permissions

# ISO 3166-2:IR
PROVINCES = {
    "IR-00": "مرکزی", "IR-01": "گیلان", "IR-02": "مازندران", "IR-03": "آذربایجان شرقی", "IR-04": "آذربایجان غربی", "IR-05": "کرمانشاه",
    "IR-06": "خوزستان", "IR-07": "فارس", "IR-08": "کرمان", "IR-09": "خراسان رضوی", "IR-10": "اصفهان", "IR-11": "سیستان و بلوچستان",
    "IR-12": "کردستان", "IR-13": "همدان", "IR-14": "چهارمحال و بختیاری", "IR-15": "لرستان", "IR-16": "ایلام", "IR-17": "کهگیلویه و بویراحمد",
    "IR-18": "بوشهر", "IR-19": "زنجان", "IR-20": "سمنان", "IR-21": "یزد", "IR-22": "هرمزگان", "IR-23": "تهران", "IR-24": "اردبیل",
    "IR-25": "قم", "IR-26": "قزوین", "IR-27": "گلستان", "IR-28": "خراسان شمالی", "IR-29": "خراسان جنوبی", "IR-30": "البرز",
}
DEPARTMENTS = {"sales": "فروش", "finance": "مالی", "warehouse": "انبار", "management": "مدیریت"}


class Command(BaseCommand):
    help = "Reference data every installation needs. Safe to run again; it never overwrites edited values."

    @transaction.atomic
    def handle(self, *args, **options):
        for code, name in PROVINCES.items():
            Province.objects.get_or_create(code=code, defaults={"name": name})
        for code, name in DEPARTMENTS.items():
            Department.objects.get_or_create(code=code, defaults={"name": name})
        seed_accounts()
        seed_templates()
        sync_permissions()
        if not Warehouse.objects.exists():
            Warehouse.objects.create(code="MAIN", name="انبار مرکزی", is_default=True)
        self.stdout.write(self.style.SUCCESS("Base data is ready."))
