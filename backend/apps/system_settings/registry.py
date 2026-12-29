"""Declares every setting: key -> (group, label, type, default, public)."""
import re

SETTINGS = {
    "company.name": ("company", "نام شرکت", "text", "ایرانیان پارت سیمرغ", True),
    "company.legal_name": ("company", "نام حقوقی", "text", "", True),
    "company.national_id": ("company", "شناسه ملی", "text", "", False),
    "company.economic_code": ("company", "کد اقتصادی", "text", "", False),
    "company.registration_number": ("company", "شماره ثبت", "text", "", False),
    "company.phone": ("company", "تلفن", "text", "", True),
    "company.mobile": ("company", "موبایل پشتیبانی", "text", "", True),
    "company.email": ("company", "ایمیل", "text", "", True),
    "company.address": ("company", "نشانی", "textarea", "", True),
    "company.postal_code": ("company", "کد پستی", "text", "", False),
    "company.working_hours": ("company", "ساعات کاری", "text", "", True),
    "company.about": ("company", "متن معرفی شرکت", "textarea", "", True),
    "company.logo": ("company", "لوگوی رسمی", "image", None, True),
    "distribution.provinces": ("company", "استان‌های تحت پوشش", "provinces", [], True),
    "money.display_unit": ("sales", "واحد نمایش پول", "choice:toman|تومان,rial|ریال", "toman", True),
    "sales.tax_rate": ("sales", "نرخ مالیات (درصد)", "decimal", "0", False),
    "sales.default_shipping": ("sales", "هزینه حمل پیش‌فرض (ریال)", "decimal", "0", False),
    "sales.auto_invoice_on_ship": ("sales", "صدور خودکار فاکتور هنگام ارسال", "boolean", True, False),
    "inventory.deduct_on": ("sales", "زمان کسر قطعی موجودی", "choice:shipment|حواله خروج,invoice|صدور فاکتور", "shipment", False),
    "checks.reminder_days": ("finance", "یادآوری چک، چند روز قبل", "integer", 3, False),
    "invoice.footer": ("finance", "یادداشت پایین فاکتور", "textarea", "", False),
    "sms.enabled": ("sms", "ارسال پیامک فعال باشد", "boolean", False, False),
    "sms.provider": ("sms", "سرویس پیامک", "choice:kavenegar|کاوه‌نگار", "kavenegar", False),
    "sms.sender": ("sms", "شماره فرستنده", "text", "", False),
    "sms.api_key": ("sms", "کلید سرویس پیامک", "secret", "", False),
    "home.slide_seconds": ("home", "مکث روی هر اسلاید (ثانیه)", "integer", 7, False),
    "home.notice_seconds": ("home", "یک دور کامل نوار اعلان (ثانیه)", "integer", 40, False),
    "seo.separator": ("seo_titles", "جداکنندهٔ عنوان", "choice:pipe|خط عمودی,dash|خط تیره,dot|نقطه,arrow|پیکان", "pipe", False),
    "seo.title_page": ("seo_titles", "الگوی عنوان صفحه‌ها", "text", "%title% %sep% %sitename%", False),
    "seo.title_product": ("seo_titles", "الگوی عنوان قطعه", "text", "%title% (%sku%) %sep% %sitename%", False),
    "seo.desc_product": ("seo_titles", "الگوی توضیح قطعه", "text", "%title%، برند %brand%، دستهٔ %category%. کد قطعه %sku%. پخش عمده به فروشگاه‌ها و تعمیرگاه‌ها.", False),
    "seo.title_category": ("seo_titles", "الگوی عنوان دسته", "text", "%title% خودرو، پخش عمده %sep% %sitename%", False),
    "seo.desc_category": ("seo_titles", "الگوی توضیح دسته", "text", "قطعات دستهٔ %title% با کد، برند و خودروی سازگار در کاتالوگ %sitename%.", False),
    "seo.title_brand": ("seo_titles", "الگوی عنوان برند", "text", "قطعات برند %title% %sep% %sitename%", False),
    "seo.desc_brand": ("seo_titles", "الگوی توضیح برند", "text", "لوازم یدکی برند %title% با کد قطعه و خودروی سازگار در کاتالوگ %sitename%.", False),
    "seo.title_manufacturer": ("seo_titles", "الگوی عنوان خودروساز", "text", "خودروهای %title% و قطعات آن‌ها %sep% %sitename%", False),
    "seo.desc_manufacturer": ("seo_titles", "الگوی توضیح خودروساز", "text", "مدل‌های %title% و قطعات یدکی سازگار با هر مدل در کاتالوگ %sitename%.", False),
    "seo.title_vehicle": ("seo_titles", "الگوی عنوان خودرو", "text", "قطعات یدکی %title% %sep% %sitename%", False),
    "seo.desc_vehicle": ("seo_titles", "الگوی توضیح خودرو", "text", "قطعات یدکی سازگار با %maker% %title% با کد، برند و دسته در کاتالوگ %sitename%.", False),
    "seo.og_image": ("seo_social", "تصویر پیش‌فرض اشتراک‌گذاری", "image", None, False),
    "seo.twitter_card": ("seo_social", "نوع کارت در ایکس", "choice:summary_large_image|تصویر بزرگ,summary|تصویر کوچک", "summary_large_image", False),
    "seo.twitter_site": ("seo_social", "شناسهٔ ایکس شرکت", "text", "", False),
    "seo.profiles": ("seo_social", "نشانی شبکه‌های اجتماعی، هر خط یکی", "textarea", "", False),
    "seo.org_type": ("seo_schema", "نوع کسب‌وکار", "choice:AutoPartsStore|فروشگاه لوازم یدکی,WholesaleStore|عمده‌فروشی,Organization|سازمان", "AutoPartsStore", False),
    "seo.schema": ("seo_schema", "دادهٔ ساختاریافته در صفحه‌ها باشد", "boolean", True, False),
    "seo.breadcrumbs": ("seo_schema", "مسیر صفحه در نتایج جستجو", "boolean", True, False),
    "seo.search_box": ("seo_schema", "جستجوی سایت معرفی شود", "boolean", True, False),
    "seo.block_all": ("seo_index", "کل سایت از موتورهای جستجو پنهان باشد", "boolean", False, False),
    "seo.sitemap": ("seo_index", "نقشهٔ سایت فعال باشد", "boolean", True, False),
    "seo.sitemap_images": ("seo_index", "تصویرها در نقشهٔ سایت بیایند", "boolean", True, False),
    "seo.noindex_product": ("seo_index", "قطعه‌ها ایندکس نشوند", "boolean", False, False),
    "seo.noindex_category": ("seo_index", "دسته‌ها ایندکس نشوند", "boolean", False, False),
    "seo.noindex_brand": ("seo_index", "برندها ایندکس نشوند", "boolean", False, False),
    "seo.noindex_vehicle": ("seo_index", "خودروها ایندکس نشوند", "boolean", False, False),
    "seo.llms": ("seo_index", "فایل llms.txt برای دستیارهای هوش مصنوعی", "boolean", True, False),
    "seo.robots_extra": ("seo_index", "خط‌های اضافهٔ robots.txt", "textarea", "", False),
    "seo.verify_google": ("seo_tools", "کد تأیید Google Search Console", "text", "", False),
    "seo.verify_bing": ("seo_tools", "کد تأیید Bing Webmaster", "text", "", False),
    "seo.verify_yandex": ("seo_tools", "کد تأیید Yandex", "text", "", False),
    "seo.verify_pinterest": ("seo_tools", "کد تأیید Pinterest", "text", "", False),
    "seo.ga4": ("seo_tools", "شناسهٔ Google Analytics", "text", "", False),
    "seo.indexnow_key": ("seo_tools", "کلید IndexNow", "text", "", False),
}


# An empty colour means "original" for the main colours and "follows the main colours" for the areas (frontend/src/lib/theme.ts).
_COLORS = {
    "theme_main": {
        "brand": "رنگ اصلی برند", "accent": "رنگ دوم (تأکیدی)", "page": "زمینهٔ صفحه‌ها", "card": "زمینهٔ کارت‌ها و پنجره‌ها",
        "title": "تیترها و پیوندها", "ink": "متن", "muted": "متن کم‌رنگ", "line": "خط‌ها و جداکننده‌ها",
    },
    "theme_site": {
        "header": "زمینهٔ سربرگ", "header_ink": "نوشتهٔ سربرگ", "notice": "زمینهٔ نوار اعلان", "notice_ink": "نوشتهٔ نوار اعلان",
        "banner_blue": "زمینهٔ بنر آبی", "banner_orange": "زمینهٔ بنر نارنجی", "banner_light": "زمینهٔ بنر روشن",
        "story": "بخش «هر قطعه، سر جای خودش»", "cta": "بخش «همکار ما شوید»", "map": "نقشهٔ ایران",
        "footer": "زمینهٔ پابرگ", "footer_ink": "نوشتهٔ پابرگ",
    },
    "theme_controls": {
        "button": "دکمهٔ اصلی", "button_ink": "نوشتهٔ دکمهٔ اصلی", "button2": "دکمهٔ دوم", "button2_ink": "نوشتهٔ دکمهٔ دوم",
        "field": "زمینهٔ فیلدها", "field_line": "دور فیلدها",
    },
    "theme_panel": {"side": "زمینهٔ منوی پنل‌ها", "side_ink": "نوشتهٔ منوی پنل‌ها", "side_mark": "نشانگر و عدد منو", "chart": "نمودارها"},
    "theme_status": {"ok": "موفق و تأییدشده", "bad": "خطا و ردشده", "wait": "در انتظار", "info": "اطلاع"},
}
SETTINGS |= {f"theme.{name}": (group, label, "color", "", False) for group, items in _COLORS.items() for name, label in items.items()}


def _verification(value):
    """People paste the whole meta tag; only its content is needed."""
    found = re.search(r"""content=["']([^"']+)""", value)
    return _matching(r"[\w.=-]*")(found[1] if found else value)


def _matching(pattern):
    def clean(value):
        value = value.strip()
        if value and not re.fullmatch(pattern, value, re.ASCII):
            raise ValueError
        return value
    return clean


def _robots(value):
    lines = [line.strip() for line in value.splitlines()]
    if any(line and not re.match(r"(?i)(#|(user-agent|allow|disallow|crawl-delay|sitemap|content-signal)\s*:)", line) for line in lines):
        raise ValueError
    return "\n".join(lines).strip()


def _profiles(value):
    lines = [line.strip() for line in value.splitlines() if line.strip()]
    if not all(re.fullmatch(r"https://\S+", line) for line in lines):
        raise ValueError
    return "\n".join(lines)


def _between(low, high):
    def clean(value):
        if not low <= int(value) <= high:
            raise ValueError
        return value
    return clean


CLEANERS = {
    "home.slide_seconds": _between(3, 60), "home.notice_seconds": _between(10, 300),
    "seo.verify_google": _verification, "seo.verify_bing": _verification, "seo.verify_yandex": _verification, "seo.verify_pinterest": _verification,
    "seo.ga4": _matching(r"G-[A-Z0-9]{4,20}"), "seo.indexnow_key": _matching(r"[A-Za-z0-9-]{8,128}"),
    "seo.twitter_site": _matching(r"@?\w{1,30}"), "seo.robots_extra": _robots, "seo.profiles": _profiles,
}
GROUPS = {"company": "مشخصات شرکت", "sales": "فروش و انبار", "finance": "مالی و فاکتور", "sms": "پیامک"}
HOME_GROUPS = {"home": "حرکت بنر و نوار اعلان"}
THEME_GROUPS = {"theme_main": "رنگ‌های اصلی", "theme_site": "بخش‌های سایت", "theme_controls": "دکمه‌ها و فیلدها", "theme_panel": "پنل‌ها", "theme_status": "وضعیت‌ها"}
SEO_GROUPS = {"seo_titles": "عنوان و توضیح", "seo_social": "شبکه‌های اجتماعی", "seo_schema": "دادهٔ ساختاریافته", "seo_index": "ایندکس و نقشهٔ سایت", "seo_tools": "ابزار وبمستر"}
