# استقرار

> حالت «سرور مشترک» (پایین) روی سرور واقعی اجرا شده است. حالت مستقل با گواهی TLS خودش هنوز اجرا نشده؛ اولین بار آن را روی سرور آزمایشی امتحان کنید.

## سرور مشترک، پشت Nginx Proxy Manager و آروان

برای سروری که سایت‌های دیگر هم دارد و به npm دسترسی ندارد. هیچ پورتی باز نمی‌شود؛ NPM از شبکهٔ `npm_default` به `simorgh-nginx:80` می‌رسد.

1. در `/opt/simorgh/.env` علاوه بر مقدارهای `.env.example` این دو را بگذارید: `COMPOSE_FILE=docker-compose.yml:docker-compose.proxy.yml` و `PIP_INDEX_URL` (نشانی mirror پایتون).
2. از دستگاه توسعه: `DOMAIN=دامنه deploy/scripts/release.sh root@server`. سایت همین‌جا ساخته و فرستاده می‌شود. اگر فقط backend عوض شده `ONLY=backend` را جلویش بگذارید.
3. در NPM یک Proxy Host با مقصد `http://simorgh-nginx:80` بسازید و در DNS رکورد A زیردامنه را به سرور بدهید.
4. دادهٔ اولیه: `load_catalog_base`، `load_home_content` و `import_price_list FILE [--brand نام]` (با `docker compose exec backend python manage.py`)، سپس `create_super_admin`.

Nginx داخلی نشانی واقعی بازدیدکننده را فقط وقتی از سرآیند آروان می‌پذیرد که درخواست از IP آروان آمده باشد. اگر آروان فهرست IP را عوض کرد، `deploy/nginx/behind-proxy.conf.template` را به‌روز کنید. مسیر آروان تا سرور تا وقتی در NPM گواهی نباشد HTTP است.

## نصب

1. DNS دامنه را به سرور وصل کنید و Docker را نصب کنید.
2. `.env.example` را به `.env` کپی و پر کنید. از `FIELD_ENCRYPTION_KEY` بیرون از سرور نسخه نگه دارید؛ بدون آن کلید پیامک، رمز پارسیان و کلیدهای پی‌استار خوانده نمی‌شوند.
3. گواهی TLS را در `deploy/nginx/certs/fullchain.pem` و `privkey.pem` بگذارید.
4. اجرا و ساخت مدیر:

```bash
docker compose up -d --build
```

```bash
docker compose exec backend python manage.py create_super_admin
```

سرویس `migrate` در هر اجرا migration و دادهٔ پایه را اعمال می‌کند. `seed_demo` در production اجرا نمی‌شود؛ هرگز دیتابیس توسعه را به سرور منتقل نکنید.

عکس مدل‌ها و نشان خودروسازها را می‌توان از پنل مدیر بارگذاری کرد. `python manage.py load_vehicle_images` برای نام‌های شناخته‌شده‌ای که تصویر ندارند عکس آزاد می‌گذارد و به تصویرهای بارگذاری‌شده دست نمی‌زند.

نمونهٔ اولیهٔ بنرها و نوار اعلان: `docker compose exec backend python manage.py load_home_content`.

اگر چند نسخه از frontend اجرا می‌کنید، نشانی داخلی بقیه را در `CACHE_PEERS` هر کدام بگذارید تا «پاک کردن کش» روی همه اثر کند.

## پیش از استفادهٔ واقعی

- در «سئو»: کد Google Search Console، تصویر اشتراک‌گذاری و نشانی شبکه‌های اجتماعی؛ سپس ثبت `/sitemap.xml` در Search Console.
- در تنظیمات: مشخصات و لوگوی شرکت، نرخ مالیات (پیش‌فرض صفر)، کلید و شمارهٔ فرستندهٔ کاوه‌نگار.
- تأیید حسابدار برای سرفصل‌ها و ثبت‌ها، سپس ماندهٔ اول دورهٔ مشتریان و موجودی اولیه با بها.
- در «پرداخت»: کارت‌های شرکت و تنظیم پی‌استار، طبق [PAYMENTS.md](PAYMENTS.md).
- ارسال یک پیامک واقعی و بررسی یک فاکتور چاپی.

## به‌روزرسانی

پشتیبان بگیرید، کد تازه را بگیرید و `docker compose up -d --build` را بزنید. پس از هر تغییر گواهی: `docker compose exec nginx nginx -s reload`.

## پشتیبان‌گیری

```bash
KEEP_DAYS=30 deploy/scripts/backup.sh
```

دیتابیس، فایل‌ها و checksum در `backups/<زمان>` ذخیره می‌شوند. در cron روزانه بگذارید و نسخه را **بیرون از سرور** هم کپی کنید. `.env` در پشتیبان نیست. `KEEP_DAYS` نسخه‌های قدیمی‌تر را حذف می‌کند.

بازیابی همهٔ دادهٔ فعلی را پاک می‌کند و نام دیتابیس را برای تأیید می‌پرسد:

```bash
docker compose stop worker beat nginx
```

```bash
deploy/scripts/restore.sh backups/20260101-020000
```

```bash
docker compose up -d
```

هر چند ماه یک بار بازیابی را روی سرور آزمایشی امتحان کنید. نسخهٔ `pg_dump` باید با نسخهٔ سرور یکی باشد؛ در Docker همین‌طور است.

## بدون Docker

متغیرهای بخش آخر `.env.example` را تنظیم کنید، `DJANGO_SETTINGS_MODULE=config.settings.prod` بگذارید و این‌ها را زیر systemd اجرا کنید: `gunicorn config.wsgi`، `celery -A config worker`، فقط یک `celery -A config beat`، و خروجی `.next/standalone` (با کپی `.next/static` و `public` کنارش). `BACKEND_URL` باید هنگام `pnpm build` هم تنظیم باشد. `USE_X_ACCEL_REDIRECT` و `TRUST_INTERNAL_REQUESTS` را فقط وقتی روشن کنید که Nginx همین مخزن جلوی Django است و پورت Django از بیرون بسته است.

## نگهداری

سلامت: `/api/health/`. گزارش‌ها: `docker compose logs -f backend worker beat`. اگر beat خاموش باشد پرداخت‌های نیمه‌کارهٔ پی‌استار پیگیری نمی‌شوند، پیامک در صف می‌ماند و یادآوری چک فرستاده نمی‌شود.
