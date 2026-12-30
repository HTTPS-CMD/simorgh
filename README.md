# سامانهٔ B2B و ERP ایرانیان پارت سیمرغ

سایت عمومی، پنل مشتری نقدی و اعتباری (قابل نصب روی گوشی)، و پنل مدیر، فروش و مالی برای پخش عمدهٔ لوازم یدکی.

- `backend/`: Django 5.2، DRF، Celery، PostgreSQL، Redis
- `frontend/`: Next.js 16، React 19، TypeScript، Tailwind 4
- `deploy/`: Nginx و اسکریپت پشتیبان‌گیری

## اجرای محلی

پیش‌نیاز: Python 3.12 به بالا با [uv](https://docs.astral.sh/uv/)، Node 22 با pnpm، PostgreSQL 16، Redis.

```bash
createdb simorgh
redis-server --port 6395 --daemonize yes

cd backend
uv sync
export DJANGO_SETTINGS_MODULE=config.settings.dev
uv run python manage.py migrate
uv run python manage.py seed_base
uv run python manage.py seed_demo          # دادهٔ نمایشی؛ فقط توسعه و فقط روی دیتابیس خالی
uv run python manage.py runserver 8100
uv run celery -A config worker -B          # ترمینال جدا؛ پیامک، یادآوری و صف پارسیان

cd frontend                                # ترمینال جدا
pnpm install
pnpm dev                                   # http://localhost:3100
```

اگر `LOGIN_ACCOUNTS.md` در پوشهٔ پروژه هست، شماره‌ها و رمز حساب‌های نمایشی در آن است (در Git ثبت نمی‌شود).

بدون دادهٔ نمایشی، به‌جای `seed_demo` اولین مدیر را با `uv run python manage.py create_super_admin` بسازید. شماره‌ها و رمز حساب‌های نمایشی در
`backend/apps/system_settings/management/commands/seed_demo.py` است.

## بررسی کد

```bash
cd backend && uv run pytest && uv run ruff check .
cd frontend && pnpm typecheck && pnpm lint && pnpm build && pnpm e2e
```

## مستندات

| سند | موضوع |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | ساختار، قواعد و امنیت |
| [DATABASE_SCHEMA](docs/DATABASE_SCHEMA.md) | جدول‌ها، قیدها و triggerها |
| [API_DOCUMENTATION](docs/API_DOCUMENTATION.md) | قراردادهای API و فهرست مسیرها |
| [RBAC_MATRIX](docs/RBAC_MATRIX.md) | نقش‌ها و مجوزها |
| [ORDER_WORKFLOW](docs/ORDER_WORKFLOW.md) | گردش سفارش و انبار |
| [ACCOUNTING_WORKFLOW](docs/ACCOUNTING_WORKFLOW.md) | ثبت‌های حسابداری، چک و اعتبار |
| [PARSIAN_INTEGRATION](docs/PARSIAN_INTEGRATION.md) | وضعیت و مسیر اتصال به پارسیان |
| [DESIGN](docs/DESIGN.md) | رنگ، نوشته، فاصله، حرکت و الگوها |
| [PAYMENTS](docs/PAYMENTS.md) | کارت به کارت، پی‌استار و راه‌اندازی آن |
| [Brand](docs/brand/README.md) | لوگو، طرح‌ها و فایل‌ها |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | استقرار، پشتیبان‌گیری و بازیابی |
| [TESTING](docs/TESTING.md) | تست‌ها و آنچه آزمایش نشده |
| [IMPLEMENTATION_PLAN](docs/IMPLEMENTATION_PLAN.md) | وضعیت پروژه |
