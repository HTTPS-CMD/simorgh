"""Single source of permission codes. Synced to the database after every migrate."""

PERMISSIONS = {
    "customers": ("مشتریان", {
        "customers.view": "مشاهدهٔ مشتریان",
        "customers.create": "ایجاد مشتری",
        "customers.update": "ویرایش مشتری",
        "registrations.review": "بررسی درخواست همکاری",
    }),
    "employees": ("کارمندان", {"employees.manage": "مدیریت کارمندان و کاربران"}),
    "roles": ("نقش‌ها", {"roles.manage": "مدیریت نقش‌ها و مجوزها"}),
    "products": ("محصولات", {
        "products.view": "مشاهدهٔ محصولات",
        "products.create": "ایجاد محصول",
        "products.update": "ویرایش محصول",
        "products.delete": "حذف محصول",
        "products.import": "ورود محصولات از اکسل",
        "prices.view": "مشاهدهٔ همهٔ قیمت‌ها",
        "prices.update": "تغییر قیمت‌ها",
        "catalog.manage": "مدیریت برند، دسته و خودرو",
    }),
    "inventory": ("انبار", {
        "inventory.view": "مشاهدهٔ موجودی و گردش انبار",
        "inventory.receive": "ثبت ورود کالا",
        "inventory.issue": "ثبت خروج کالا",
        "inventory.adjust": "اصلاح موجودی",
        "inventory.settings": "مدیریت انبارها و حد موجودی",
    }),
    "orders": ("سفارش‌ها", {
        "orders.view": "مشاهدهٔ سفارش‌ها",
        "orders.create": "ثبت سفارش برای مشتری",
        "orders.approve": "تأیید سفارش",
        "orders.reject": "رد سفارش",
        "orders.fulfill": "آماده‌سازی، ارسال و تحویل",
        "orders.cancel": "لغو سفارش",
        "orders.changes": "بررسی درخواست تغییر",
        "orders.notes": "یادداشت داخلی",
    }),
    "finance": ("مالی", {
        "finance.view": "داشبورد مالی و حساب مشتریان",
        "payments.view": "مشاهدهٔ پرداخت‌ها",
        "payments.create": "ثبت دریافت و پرداخت",
        "payments.approve": "تأیید یا رد پرداخت",
        "payments.settings": "تنظیم روش‌های پرداخت و درگاه",
        "bank.view": "مشاهدهٔ حساب‌ها و تراکنش‌های بانکی",
        "bank.manage": "مدیریت حساب‌ها و تراکنش‌های بانکی",
        "checks.view": "مشاهدهٔ چک‌ها",
        "checks.manage": "ثبت و تغییر وضعیت چک",
        "credits.view": "مشاهدهٔ اعتبارها",
        "credits.manage": "تغییر سقف و بررسی درخواست اعتبار",
        "accounting.view": "مشاهدهٔ دفتر حساب",
        "accounting.post": "ثبت سند و سند معکوس",
        "accounting.close": "بستن دورهٔ مالی",
    }),
    "invoices": ("فاکتورها", {
        "invoices.view": "مشاهدهٔ اسناد فروش",
        "invoices.create": "صدور فاکتور و رسید",
        "invoices.return": "صدور برگشت و اعتبارنامه",
    }),
    "campaigns": ("جشنواره‌ها", {
        "campaigns.view": "مشاهدهٔ جشنواره‌ها",
        "campaigns.manage": "مدیریت جشنواره‌ها",
    }),
    "reports": ("گزارش‌ها", {
        "reports.sales": "گزارش فروش",
        "reports.finance": "گزارش مالی",
        "reports.inventory": "گزارش انبار",
        "reports.employees": "گزارش عملکرد کارمندان",
    }),
    "site": ("سایت", {
        "content.manage": "مدیریت بنر و نوار اعلان",
        "seo.manage": "مدیریت سئو",
        "theme.manage": "تغییر رنگ‌بندی سایت و پنل‌ها",
    }),
    "notifications": ("اطلاع‌رسانی", {"notifications.manage": "مدیریت پیامک و قالب‌ها"}),
    "integration": ("پارسیان", {
        "integration.view": "مشاهدهٔ وضعیت اتصال",
        "integration.manage": "مدیریت اتصال پارسیان",
    }),
    "system": ("سیستم", {
        "audit.view": "مشاهدهٔ گزارش فعالیت",
        "settings.manage": "تنظیمات سیستم",
        "contact.view": "پیام‌های تماس با ما",
    }),
    "portal": ("پنل مشتری", {
        "portal.catalog": "کاتالوگ قیمت‌دار",
        "portal.orders": "ثبت و پیگیری سفارش",
        "portal.payments": "پرداخت‌ها و فاکتورها",
        "portal.finance": "حساب، چک و اعتبار",
    }),
}
ALL_CODES = {code for _, group in PERMISSIONS.values() for code in group}
PORTAL_CODES = set(PERMISSIONS["portal"][1])
STAFF_CODES = ALL_CODES - PORTAL_CODES

SUPER_ADMIN = "super_admin"
CREDIT = "credit"
CASH = "cash"

_SALES_EMPLOYEE = {
    "customers.view", "products.view", "prices.view", "inventory.view", "orders.view", "orders.create",
    "orders.approve", "orders.reject", "orders.notes", "orders.fulfill", "campaigns.view",
}
_FINANCE_EMPLOYEE = {
    "customers.view", "orders.view", "finance.view", "payments.view", "payments.create", "checks.view",
    "credits.view", "invoices.view", "invoices.create", "bank.view",
}
DEFAULT_ROLES = {
    SUPER_ADMIN: ("مدیر کل", "staff", STAFF_CODES),
    "sales_manager": ("مدیر فروش", "staff", _SALES_EMPLOYEE | {
        "customers.create", "customers.update", "registrations.review", "orders.cancel", "orders.changes",
        "reports.sales", "reports.inventory", "invoices.view", "contact.view", "campaigns.manage",
    }),
    "finance_manager": ("مدیر مالی", "staff", _FINANCE_EMPLOYEE | {
        "payments.approve", "payments.settings", "bank.manage", "checks.manage", "credits.manage", "accounting.view",
        "accounting.post", "accounting.close", "invoices.return", "reports.finance",
    }),
    "sales_employee": ("کارشناس فروش", "staff", _SALES_EMPLOYEE),
    "finance_employee": ("کارشناس مالی", "staff", _FINANCE_EMPLOYEE),
    CREDIT: ("مشتری اعتباری", "customer", PORTAL_CODES),
    CASH: ("مشتری نقدی", "customer", {"portal.catalog", "portal.orders", "portal.payments"}),
}
