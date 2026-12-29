"""Gives an empty home page its first slides, cards and announcements. Does nothing once an administrator has made any."""
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.content.models import Banner, Notice
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file

HERO = [
    dict(title="قطعهٔ درست،", highlight="برای همان خودرو", subtitle="خودروساز و مدل را انتخاب کنید و فقط قطعه‌های سازگار با همان خودرو را ببینید.",
         button_label="انتخاب خودرو", link="/catalog", theme="blue", art="disc", image="racks"),
    dict(title="کد قطعه را بزنید،", highlight="سفارش آماده است", subtitle="تعمیرکارها با کد یا نام قطعه، از همان کنار چال سرویس سفارش می‌دهند.",
         button_label="جستجوی قطعه", link="/products", theme="orange", art="shock", image="mechanic"),
    dict(title="همکار ما شوید،", highlight="با قیمت همکاری بخرید", subtitle="بعد از تأیید مدارک، قیمت و موجودی واقعی و خرید اعتباری در پنل شما فعال می‌شود.",
         button_label="درخواست همکاری", link="/cooperate", theme="blue", art="gears", image="brake"),
]
PROMO = [
    dict(title="خرید اعتباری", highlight="ویژهٔ همکاران", subtitle="تا سقف اعتبار تأییدشده بخرید و چک و مانده را در پنل ببینید.", button_label="شرایط همکاری", link="/cooperate", theme="orange", art="gears"),
    dict(title="سفارش سریع", highlight="با کد قطعه", subtitle="فهرست کدها را وارد کنید؛ قیمت و موجودی همان لحظه نشان داده می‌شود.", button_label="ورود به پنل", link="/login", theme="blue", art="plug"),
    dict(title="ترمز و جلوبندی", highlight="برای خودروهای داخلی", subtitle="لنت، دیسک، سیبک و کمک‌فنر را از روی مدل خودرو پیدا کنید.", button_label="دیدن خودروها", link="/catalog", theme="light", art="shock"),
]
NOTICES = [
    ("قیمت و موجودی بعد از تأیید حساب همکاری نمایش داده می‌شود.", "/cooperate"),
    ("قطعه را از روی خودروساز و مدل خودرو پیدا کنید.", "/catalog"),
    ("سؤالی دارید؟ پیام بگذارید تا واحد فروش تماس بگیرد.", "/contact"),
]


class Command(BaseCommand):
    help = __doc__

    @transaction.atomic
    def handle(self, *args, **options):
        if Banner.objects.exists() or Notice.objects.exists():
            self.stdout.write("Home content already exists.")
            return
        for position, rows in (("hero", HERO), ("promo", PROMO)):
            for i, row in enumerate(rows):
                name = row.get("image")
                Banner.objects.create(**row | {"position": position, "sort_order": i, "image": self._image(name) if name else None})
        Notice.objects.bulk_create([Notice(text=t, link=link, sort_order=i) for i, (t, link) in enumerate(NOTICES)])
        self.stdout.write("Home content added.")

    def _image(self, name):
        path = settings.BASE_DIR / "assets" / "home" / f"{name}.jpg"
        return store_file(SimpleUploadedFile(path.name, path.read_bytes(), "image/jpeg"), FileAttachment.Kind.PUBLIC_IMAGE)
