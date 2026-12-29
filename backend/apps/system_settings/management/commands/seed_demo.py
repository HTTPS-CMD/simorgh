"""
Demonstration data for development. Refuses to run in production.

Everything goes through the real services with a moving clock, so stock, ledger, credit and documents agree with each other.
All people, shops, brands and numbers are made up. Every account uses the password below; it only exists on development machines.
"""
import random
from datetime import timedelta
from unittest import mock

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.accounting.models import BankAccount
from apps.accounts.models import User
from apps.brands.models import Brand
from apps.campaigns.models import Campaign, DiscountRule
from apps.categories.models import Category
from apps.checks.services import change_status, register_check
from apps.common.exceptions import BusinessError
from apps.customers.models import Province
from apps.customers.services import change_registration_status, register_customer
from apps.employees.models import Department, Employee
from apps.finance.services import change_credit_limit, ledger_mismatches, request_credit
from apps.inventory.models import Inventory
from apps.inventory.services import default_warehouse, receive, update_limits
from apps.orders.models import Order
from apps.orders.services import (
    advance,
    approve_order,
    cancel_order,
    place_order,
    reject_order,
    request_change,
)
from apps.payments.services import approve_payment, create_payment
from apps.permissions.models import Role, UserRole
from apps.pricing.services import set_prices
from apps.products.services import save_product
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file, update_settings
from apps.vehicles.models import VehicleManufacturer, VehicleModel

DEMO_PASSWORD = "Simorgh-demo-1405"
STAFF = [  # mobile, name, role, department
    ("09100000001", "مدیر کل نمونه", "super_admin", "management"), ("09100000002", "مدیر فروش نمونه", "sales_manager", "sales"),
    ("09100000003", "مدیر مالی نمونه", "finance_manager", "finance"), ("09100000004", "کارشناس فروش نمونه", "sales_employee", "sales"),
    ("09100000005", "کارشناس مالی نمونه", "finance_employee", "finance"),
]
CUSTOMERS = [  # mobile, name, business, type, province, city, credit in Rial
    ("09110000001", "کاظم مرادی", "یدکی آسمان", "retailer", "IR-23", "تهران", 6_000_000_000), ("09110000002", "نرگس شریفی", "لوازم یدکی نگین", "retailer", "IR-10", "اصفهان", 4_000_000_000),
    ("09110000003", "بهروز کمالی", "فروشگاه قطعات سپید", "retailer", "IR-09", "مشهد", 2_500_000_000), ("09110000004", "لیلا رستمی", "یدک‌سرای مهر", "retailer", "IR-07", "شیراز", 0),
    ("09110000011", "حمید جلالی", "تعمیرگاه جلالی", "technician", "IR-23", "تهران", 0), ("09110000012", "سارا بهمنی", "مرکز فنی بهمن", "technician", "IR-30", "کرج", 0),
    ("09110000013", "یونس قادری", "اتوسرویس شمال", "technician", "IR-02", "ساری", 0),
]
WAITING = [("09110000021", "پیمان حسنی", "یدکی کوهستان", "retailer", "IR-05", "کرمانشاه"), ("09110000022", "مینا توکلی", "تعمیرگاه توکلی", "technician", "IR-03", "تبریز")]
VEHICLES = {
    "ایران‌خودرو": [("پژو ۲۰۶", 1380, 1402), ("پژو پارس", 1378, 1403), ("سمند", 1381, 1402), ("دنا", 1394, None), ("تارا", 1400, None)],
    "سایپا": [("پراید", 1372, 1399), ("تیبا", 1388, 1401), ("کوییک", 1396, None), ("شاهین", 1399, None)],
    "پارس‌خودرو": [("تندر ۹۰", 1385, 1397), ("ساندرو", 1393, 1398)],
    "مدیران خودرو": [("آریزو ۵", 1395, None), ("تیگو ۷", 1396, None)],
}
BRANDS = ["آرین‌قطعه", "پولادکار", "نوین‌لنت", "صافین", "برق‌آسا", "فنرساز البرز", "مهرگان موتور", "آبتین یدک"]
CATEGORIES = {
    "ترمز": ["لنت ترمز", "دیسک و کاسه"], "موتور": ["تسمه و پولی", "واشر و آب‌بندی", "شمع و وایر"], "جلوبندی و تعلیق": ["کمک‌فنر", "سیبک و طبق"],
    "فیلتر و روغن": ["فیلتر روغن", "فیلتر هوا", "روغن موتور"], "برق خودرو": ["دینام و استارت", "باتری", "حسگرها"],
    "سیستم خنک‌کننده": ["رادیاتور", "واترپمپ"], "بدنه و چراغ": ["چراغ جلو", "آینه"], "انتقال قدرت": ["کیت کلاچ", "پلوس"],
}
# name, subcategory, brand index, base price in thousand Toman, part type
PRODUCTS = [
    ("لنت ترمز جلو", "لنت ترمز", 2, 620, "دیسکی"), ("لنت ترمز عقب", "لنت ترمز", 2, 480, "کفشکی"), ("دیسک ترمز جلو", "دیسک و کاسه", 1, 1450, "خنک‌شونده"),
    ("تسمه تایم", "تسمه و پولی", 6, 890, "لاستیکی"), ("پولی هرزگرد", "تسمه و پولی", 6, 540, "فلزی"), ("واشر سرسیلندر", "واشر و آب‌بندی", 0, 760, "نسوز"),
    ("شمع موتور پایه بلند", "شمع و وایر", 4, 310, "سوزنی"), ("وایر شمع", "شمع و وایر", 4, 720, "سیلیکونی"), ("کمک‌فنر جلو", "کمک‌فنر", 5, 2350, "گازی"),
    ("کمک‌فنر عقب", "کمک‌فنر", 5, 1980, "روغنی"), ("سیبک فرمان", "سیبک و طبق", 7, 430, "چپ و راست"), ("طبق چرخ جلو", "سیبک و طبق", 7, 1650, "فولادی"),
    ("فیلتر روغن", "فیلتر روغن", 3, 145, "پیچی"), ("فیلتر هوا", "فیلتر هوا", 3, 165, "کاغذی"), ("روغن موتور ۱۰W40 چهار لیتری", "روغن موتور", 0, 1120, "نیمه‌سنتتیک"),
    ("دینام ۹۰ آمپر", "دینام و استارت", 4, 6900, "کامل"), ("استارت", "دینام و استارت", 4, 5400, "کامل"), ("باتری ۶۰ آمپر", "باتری", 4, 4300, "اتمی"),
    ("حسگر اکسیژن", "حسگرها", 4, 1890, "چهار سیم"), ("رادیاتور آب", "رادیاتور", 1, 3700, "آلومینیومی"), ("واترپمپ", "واترپمپ", 6, 1280, "پروانه فلزی"),
    ("چراغ جلو راست", "چراغ جلو", 7, 3900, "لنزدار"), ("آینه بغل برقی", "آینه", 7, 2150, "برقی"), ("کیت کلاچ", "کیت کلاچ", 6, 5200, "سه‌تکه"), ("پلوس سمت چپ", "پلوس", 1, 4100, "کامل"),
]


class Command(BaseCommand):
    help = "Fills a development database with demonstration data."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Demo data is only for development (DEBUG must be on).")
        if Order.objects.exists() or User.objects.filter(mobile=STAFF[0][0]).exists():
            raise CommandError("The database already has data. Use an empty database.")
        from config.celery import app

        app.conf.task_always_eager = True  # no worker is needed while seeding
        call_command("seed_base")
        random.seed(1405)
        self.now = timezone.now()
        self.at(75, self._master)
        self._trade()
        mismatches = ledger_mismatches()
        if mismatches:
            raise CommandError(f"Ledger mismatch: {mismatches}")
        self.stdout.write(self.style.SUCCESS(f"Demo data is ready. Logins are listed in {__name__}."))

    def at(self, days_ago, fn, *args, **kwargs):
        moment = self.now - timedelta(days=days_ago)
        with mock.patch("django.utils.timezone.now", return_value=moment):
            return fn(*args, **kwargs)

    # ------------------------------------------------------------ master data
    def _image(self, name):
        path = settings.BASE_DIR / "assets" / "demo" / f"{name}.jpg"
        if not path.exists():
            return None
        return store_file(SimpleUploadedFile(path.name, path.read_bytes(), "image/jpeg"), FileAttachment.Kind.PUBLIC_IMAGE, user=self.admin)

    def _master(self):
        self.people = {}
        for mobile, name, role, department in STAFF:
            user = User.objects.create_user(mobile, DEMO_PASSWORD, full_name=name, kind="staff")
            UserRole.objects.create(user=user, role=Role.objects.get(code=role))
            Employee.objects.create(user=user, department=Department.objects.get(code=department), personnel_code=mobile[-3:], job_title=name.replace(" نمونه", ""))
            self.people[role] = user
        self.admin = self.people["super_admin"]
        update_settings({"distribution.provinces": ["IR-23", "IR-30", "IR-10", "IR-09", "IR-07", "IR-02", "IR-03", "IR-05"], "sales.tax_rate": "10"})
        for title, bank in (("حساب جاری فروش", "بانک نمونه یک"), ("حساب پشتیبان", "بانک نمونه دو")):
            BankAccount.objects.create(title=title, bank_name=bank, holder_name="ایرانیان پارت سیمرغ (نمونه)", account_number="000-000-0000", show_to_customers=True)
        brands = [Brand.objects.create(name=n, slug=n.replace(" ", "-").replace("\u200c", "-"), sort_order=i) for i, n in enumerate(BRANDS)]
        subs = {}
        for i, (parent, children) in enumerate(CATEGORIES.items()):
            top = Category.objects.create(name=parent, slug=parent.replace(" ", "-"), sort_order=i, image=self._image(f"category-{i + 1}"))
            for j, child in enumerate(children):
                subs[child] = Category.objects.create(name=child, slug=child.replace(" ", "-"), parent=top, sort_order=j)
        cars = []
        for i, (maker, models) in enumerate(VEHICLES.items()):
            manufacturer = VehicleManufacturer.objects.create(name=maker, slug=maker.replace(" ", "-").replace("\u200c", "-"), sort_order=i)
            for j, (name, start, end) in enumerate(models):
                cars.append(VehicleModel.objects.create(manufacturer=manufacturer, brand=maker, name=name, slug=name.replace(" ", "-"), year_from=start, year_to=end, sort_order=j))
        call_command("load_vehicle_images")
        call_command("load_home_content")
        warehouse, self.products, number = default_warehouse(), [], 1000
        for i, (name, sub, brand, price, part_type) in enumerate(PRODUCTS):
            for car in random.sample(cars, 2):
                number += 7
                base = price * 10_000
                fits = {car, *random.sample(cars, 2)}
                product = save_product(
                    None, name=f"{name} {car.name}", sku=f"SP-{number}", brand=brands[brand], category=subs[sub], part_type=part_type, unit="عدد",
                    min_order_quantity=random.choice([1, 1, 1, 2]), is_featured=i % 5 == 0, barcodes=[f"626{number:07d}"], vehicles=list(fits),
                    parsian_code=f"P{number}", description=f"{name} مناسب {car.name}. دادهٔ نمونه برای محیط توسعه.")
                set_prices(product, {"base": base, "retailer": base * 82 // 100 // 10000 * 10000, "technician": base * 90 // 100 // 10000 * 10000}, user=self.admin)
                stock = random.choice([0, 9, 14, 60, 90, 120])
                if stock:
                    receive(product, warehouse, stock, user=self.admin, unit_cost=base * 65 // 100, description="موجودی اولیهٔ نمونه")
                    update_limits(Inventory.objects.get(product=product), safety_stock=2, low_stock_threshold=12)
                    self.products.append(product)
        self._campaigns(subs)
        self.customers = [self._customer(*row) for row in CUSTOMERS]

    def _campaigns(self, subs):
        for title, audience, category, rules, text in (
                ("تخفیف حجمی لنت و دیسک", "retailer", "ترمز", [(5, 3), (10, 6)], "با سفارش بیشتر از هر قلم، درصد تخفیف بالاتر می‌رود."),
                ("سرویس دوره‌ای تعمیرکاران", "technician", "فیلتر و روغن", [(1, 5)], "تخفیف فیلتر و روغن برای تعمیرگاه‌ها.")):
            item = Campaign.objects.create(title=title, description=text, audience=audience, scope="categories", starts_at=self.now - timedelta(days=20),
                                           ends_at=self.now + timedelta(days=40))
            item.categories.set([Category.objects.get(name=category, parent=None)])
            DiscountRule.objects.bulk_create([DiscountRule(campaign=item, kind="percent", value=v, min_quantity=q) for q, v in rules])

    def _customer(self, mobile, name, business, kind, province, city, credit, approve=True):
        customer = register_customer(
            mobile=mobile, full_name=name, password=DEMO_PASSWORD, requested_type=kind, business_name=business, activity_type="لوازم یدکی" if kind == "retailer" else "تعمیرگاه",
            national_id="0499370899", province=Province.objects.get(code=province), city=city, address="نشانی نمونه", description="دادهٔ نمونه")
        if approve:
            change_registration_status(customer.registration.pk, "approved", user=self.people["sales_manager"], customer_type=kind)
            customer.refresh_from_db()
        if credit:
            change_credit_limit(customer, credit, user=self.people["finance_manager"], reason="تعیین سقف اولیه")
        return customer

    # ----------------------------------------------------------------- trade
    def _trade(self):
        for i in range(64):
            days = 62 - i + random.random() * 0.8
            try:
                self._sale(i, max(days, 0.02), random.choice(self.customers))
            except BusinessError as exc:
                self.stdout.write(f"  skipped order {i}: {exc.message}")
        for row in WAITING:
            self.at(random.randint(1, 3), self._customer, *row, 0, approve=False)
        retailer = self.customers[2]
        self.at(1, request_credit, retailer, retailer.account.credit_limit + 1_500_000_000, "افزایش حجم خرید ماهانه")

    def _sale(self, i, days, customer):
        sales, finance = self.people["sales_employee" if i % 3 else "sales_manager"], self.people["finance_manager"]
        rows = [{"product": p.pk, "quantity": random.randint(p.min_order_quantity, 5)} for p in random.sample(self.products, random.randint(1, 4))]
        credit = bool(customer.account.credit_limit) and random.random() < 0.6
        order = self.at(days, place_order, customer, rows, user=customer.user, payment_method="credit" if credit else "cash",
                        source="quick" if customer.customer_type == "technician" else "portal")
        if days < 2.2:
            return  # still waiting for the sales team
        if i % 17 == 5:
            return self.at(days - 0.1, reject_order, order.pk, user=sales, reason="تأمین کالا در این هفته ممکن نیست")
        order = self.at(days - 0.1, approve_order, order.pk, user=sales, shipping_cost=random.choice([0, 1_500_000, 2_500_000]))
        if i % 19 == 7:
            return self.at(days - 0.3, cancel_order, order.pk, user=self.people["sales_manager"], reason="انصراف مشتری")
        if credit:
            self.at(days - 0.4, advance, order.pk, "preparing", user=sales)
        elif days < 6 and i % 2:
            payment = self.at(days - 0.3, create_payment, method="card", amount=order.total, paid_on=(self.now - timedelta(days=days)).date(), user=customer.user, customer=customer,
                              order=order, bank_account=BankAccount.objects.first(), tracking_number=f"{700000 + i}")
            return payment  # waits for finance
        else:
            self._pay(order, days - 0.3, i, finance)
        if days < 4:
            if credit:
                self.at(days - 0.6, request_change, order.pk, user=customer.user, kind="cancel", reason="تغییر برنامهٔ خرید")
            return
        self.at(days - 0.8, advance, order.pk, "ready", user=sales)
        self.at(days - 1, advance, order.pk, "shipped", user=sales, carrier="باربری نمونه", tracking_code=f"B-{4000 + i}")
        if days > 6:
            self.at(days - 3, advance, order.pk, "delivered", user=sales, receiver_name=customer.user.full_name)
        if credit and days > 12:
            self._settle(order, days, i, finance)

    def _pay(self, order, days, i, finance):
        payment = self.at(days, create_payment, method=random.choice(["card", "bank"]), amount=order.total, paid_on=(self.now - timedelta(days=days)).date(),
                          user=order.customer.user, customer=order.customer, order=order, bank_account=BankAccount.objects.first(), tracking_number=f"{500000 + i}")
        self.at(days - 0.1, approve_payment, payment.pk, user=finance)

    def _settle(self, order, days, i, finance):
        if i % 2:
            return self._pay(order, days - 8, i, finance)
        check = self.at(days - 5, register_check, user=finance, customer=order.customer, order=order, number=f"{88000 + i}", bank=random.choice(["بانک نمونه یک", "بانک نمونه دو"]),
                        amount=order.total, issuer_name=order.customer.user.full_name, due_date=(self.now - timedelta(days=days - 35)).date())
        self.at(days - 6, change_status, check.pk, "approved", user=finance)
        if days > 36:
            bank = BankAccount.objects.first()
            self.at(days - 35, change_status, check.pk, "deposited", user=finance, bank_account=bank)
            bounced = i % 8 == 0
            self.at(days - 35.5, change_status, check.pk, "bounced" if bounced else "cleared", user=finance, note="کسری موجودی" if bounced else "")
