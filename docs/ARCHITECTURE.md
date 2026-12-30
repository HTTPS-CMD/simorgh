# معماری

```
مرورگر ─ Nginx ─┬─ /api/*  → Django (gunicorn) ─ PostgreSQL
                └─ بقیه    → Next.js                 └ Redis ─ Celery worker و beat
```

مرورگر فقط یک دامنه می‌بیند. در توسعه Next نقش Nginx را دارد و `/api` را به Django می‌فرستد.

## Backend

هر ماژول کسب‌وکار یک اپ در `backend/apps` است:

- `services.py`: تنها جای نوشتن. قفل، اعتبارسنجی، تاریخچه و Audit همین‌جاست.
- `api.py`: serializer و view. منطق کسب‌وکار ندارد.
- `models.py`: داده و قیدها. `tasks.py`: کار Celery.

قواعد:

1. هیچ ماژولی دادهٔ ماژول دیگر را مستقیم تغییر نمی‌دهد؛ سرویس آن را صدا می‌زند.
2. پیامک و پارسیان بعد از commit تراکنش اجرا می‌شوند. قطع بودنشان فروش را متوقف نمی‌کند.
3. ترتیب قفل‌ها همیشه: پرداخت، سفارش، حساب مشتری، ردیف‌های انبار، شمارندهٔ اسناد، دورهٔ مالی. عملیات تازه باید همین ترتیب را رعایت کند.
4. پول `Decimal` به ریال است و در API رشته. تومان فقط در نمایش است.
5. زمان UTC ذخیره می‌شود و شمسی نمایش داده می‌شود.

## Frontend

- `src/app`: مسیرها در سه بخش عمومی، `portal` و `admin`. `src/features`: صفحه‌های هر بخش. `src/components`: اجزای مشترک.
- `DataTable` همهٔ فهرست‌ها و `AutoForm` همهٔ فرم‌های پنل مدیر را می‌سازد.
- نوع‌ها از OpenAPI تولید می‌شوند: پس از تغییر API، `pnpm api:types`.
- منو با مجوز کاربر عوض می‌شود، ولی مرجع دسترسی همیشه Backend است.

### کاتالوگ سه‌مرحله‌ای

| مسیر | مرحله |
|---|---|
| `/catalog` | انتخاب خودروساز |
| `/catalog/[maker]` | مدل‌های آن خودروساز |
| `/catalog/[maker]/[vehicle]` | قطعات سازگار؛ فیلتر، مرتب‌سازی و صفحه در آدرس می‌ماند |
| `/products`، `/products/[id]` | جستجو در همهٔ قطعات و صفحهٔ قطعه |

همین مسیرها زیر `/portal` با همان اجزا (`src/features/catalog`) هست. `/vehicles` و `/vehicles/[id]` برای لینک‌های قدیمی به کاتالوگ هدایت می‌شوند. مهمان از `public/products/` می‌خواند که قیمت و موجودی ندارد؛ مشتری فقط بعد از تأیید نشست در سرور به `portal/products/` وصل می‌شود.

قطعهٔ بدون عکس، عکس دستهٔ خود را با برچسب «عکس دسته» نشان می‌دهد. تنها تغییر API در بازطراحی: ردیف‌های پاسخ `quote` فیلد `category` (شناسهٔ دسته) هم دارند.

### لیست قیمت برندها

- هر برند یک لیست قیمت است؛ جدول جدایی برای لیست وجود ندارد. `Brand.in_price_menu` لیست را به منوی پنل مدیر و مشتری می‌آورد و `price_list_at` زمان آخرین ورود است.
- مشتری در `/portal/price-lists` فقط قیمت حساب خودش را می‌بیند. مهمان قیمت و موجودی را نمی‌بیند.
- `apps/products/importing.py` هم فایل خروجی خودمان را می‌خواند، هم لیست تأمین‌کننده را («کد کالا»، «نام کالا»، «قیمت فروش»، «موجودی»). `naming.py` نام برند، گروه و خودرو را یکدست می‌کند. واحد قیمت لیست هنگام ورود انتخاب می‌شود (پیش‌فرض تومان) و به ریال ذخیره می‌شود؛ خروجی خودمان همیشه ریال است. قیمت خالی یا کمتر از ۱۰۰ یعنی «بدون قیمت».
- `Product.supply`: لیست تأمین‌کننده فقط «موجود» یا «ناموجود» می‌گوید، پس تعدادی ساخته نمی‌شود و انبار هم رزرو نمی‌کند. کالایی که در انبار شمرده می‌شود `stock` می‌ماند و ورود اکسل آن را عوض نمی‌کند.

### طراحی و حرکت

- رنگ سازمانی آبی `#020c79` و نارنجی `#ff7c01` است. نشان، آچار تخت و سر سیمرغ است: دهانهٔ آچار منقار، مهره چشم و سه پر تاج (`docs/brand`). قواعد کامل طراحی در [DESIGN.md](DESIGN.md) و پرداخت در [PAYMENTS.md](PAYMENTS.md).
- رنگ، سایه و اندازه‌ها در `src/app/globals.css` (`@theme`). `surface` کارت سفید و `enter` ورود پلکانی است. متن نارنجی فقط با `orange-ink` نوشته می‌شود تا کنتراست کافی باشد.
- `src/components/motion`: فنرهای مشترک (`presets.ts`)، `Morph` و `Swap` و `Ticker` برای تغییر حالت، `Tilt` برای کج‌شدن کارت با ماوس. در لمس و «کاهش حرکت» کارت ثابت می‌ماند.
- هر چیزی که مدام حرکت می‌کند کلاس `moves` دارد؛ دکمهٔ توقف صفحهٔ اصلی همه را با هم نگه می‌دارد و «کاهش حرکت» سیستم خاموششان می‌کند.
- پنل مشتری پوستهٔ جدا دارد (`src/features/portal/nav.tsx`) با نوار پایین در موبایل؛ پنل کارکنان همان `PanelShell` است.

### رنگ‌بندی

- مدیر با مجوز `theme.manage` در `/admin/theme` کد رنگ هر بخش را می‌گذارد. سرور فقط کدهای انتخابی را نگه می‌دارد (`theme.*` در تنظیمات)؛ خالی یعنی رنگ اولیه یا پیرو رنگ اصلی.
- همهٔ قاعده‌ها در `src/lib/theme.ts` است: رنگ نوشته، hover و زمینهٔ کم‌رنگ از همان کدها حساب می‌شود. مقدارهای اولیه در `globals.css` هم هست و باید با آن یکی بماند.
- `/theme.css` فقط تفاوت با رنگ اولیه را می‌دهد. در کامپوننت‌ها کد رنگ ننویسید؛ از توکن‌ها و کلاس‌های `area-*` استفاده کنید. `white` یعنی نوشتهٔ روی رنگ برند.
- فاکتور PDF و اکسل رنگ برند را از `apps/common/colors.py` می‌گیرند.

### بنر و نوار اعلان

اپ `content` بنرهای اسلایدر، کارت‌های تبلیغاتی و نوار اعلان را با تاریخ شروع و پایان نگه می‌دارد. `load_home_content` نمونهٔ اولیه را فقط وقتی می‌سازد که هنوز بنری نباشد.

### کش

سایت پاسخ‌های عمومی را تا یک دقیقه نگه می‌دارد و همه برچسب `public` دارند. ذخیره در کاتالوگ، بنر، سئو و تنظیمات کش را بی‌صدا تازه می‌کند (`lib/api/client.ts`) و دکمهٔ «پاک کردن کش» در بالای پنل همه را صفر می‌کند. Redis عمداً دست نمی‌خورد، چون محدودیت ورود و قفل کارها در آن است.

### نوع مشتری
مشتری یا نقدی است یا اعتباری (`CustomerProfile.customer_type`). متقاضی در ثبت‌نام چیزی انتخاب نمی‌کند؛ مدیر هنگام تأیید نوع را تعیین می‌کند و می‌تواند همان‌جا سقف اعتبار بدهد. قیمت، نقش و دسترسی پنل از همین نوع می‌آید. سفارش اعتباری و سقف اعتبار فقط برای مشتری اعتباری است. مشتری اعتباری با بدهی، چک وصول‌نشده یا سفارش اعتباری باز نقدی نمی‌شود.

### وب‌اپلیکیشن
`/manifest.webmanifest`، `/app-icon/*` و `/sw.js` با رنگ‌های سایت ساخته می‌شوند. Service worker هیچ داده‌ای نگه نمی‌دارد و فقط هنگام قطع اینترنت یک صفحهٔ راهنما نشان می‌دهد، چون قیمت و حساب نباید پس از خروج روی گوشی بماند. پنجرهٔ نصب (`components/install.tsx`) بعد از ورود روی گوشی باز می‌شود؛ «بعداً» آن را یک هفته می‌بندد، مگر مشتری از دکمهٔ صفحهٔ اول آمده باشد. نصب روی دامنهٔ واقعی به HTTPS نیاز دارد.

### سئو

- عنوان، توضیح، canonical و robots هر صفحه را فقط `apps/seo/services.py` تعیین می‌کند؛ سایت، پیش‌نمایش پنل و امتیاز از همان می‌خوانند. متن مدیر مقدم است و جای خالی با الگوی تنظیمات پر می‌شود.
- `src/proxy.ts` تغییر مسیرها را اجرا می‌کند و `(public)/[...path]` نشانی‌های پیدانشده را ثبت می‌کند.
- `/sitemap.xml`، `/robots.txt`، `/llms.txt` و کلید IndexNow در لحظه ساخته می‌شوند.
- دادهٔ ساختاریافتهٔ قطعه قیمت ندارد، چون قیمت فقط برای همکاران است؛ پس گوگل نتیجهٔ غنی محصول نشان نمی‌دهد. Tag Manager هم پشتیبانی نمی‌شود، چون هر کسی با دسترسی به آن می‌تواند اسکریپت دلخواه در سایت اجرا کند.

## امنیت

| موضوع | روش |
|---|---|
| ورود | کوکی نشست HttpOnly و SameSite، همراه CSRF. توکنی در دسترس JavaScript نیست |
| دسترسی | هر endpoint مجوز مشخص دارد؛ دادهٔ مشتری در خود queryset محدود می‌شود |
| حدس رمز | محدودیت تعداد برای ورود، ثبت‌نام، کد پیامکی، تماس و بارگذاری |
| فایل | نوع از محتوا تشخیص داده می‌شود، تصویر دوباره کدگذاری می‌شود، مدارک خصوصی فقط پس از بررسی مجوز |
| اسرار | کلید پیامک و رمز پارسیان در دیتابیس با `FIELD_ENCRYPTION_KEY` رمز می‌شوند و API آن‌ها را برنمی‌گرداند |
| تاریخچه | سند قطعی، گردش انبار، گردش حساب و Audit با trigger دیتابیس تغییرناپذیرند |
| سربرگ‌ها | CSP، HSTS، nosniff و منع نمایش در frame |

محدودیت‌های شناخته‌شده:

- CSP اسکریپت درون‌صفحه‌ای را مجاز می‌داند (`unsafe-inline`)، چون Next بدون nonce به آن نیاز دارد.
- Pillow 13.0.0 آسیب‌پذیری CVE-2026-137940 را در `ImageMath` دارد. این سامانه از آن ماژول استفاده نمی‌کند و فقط JPG، PNG و WebP می‌پذیرد. در زمان نوشتن نسخهٔ اصلاح‌شده منتشر نشده بود؛ پس از انتشار به‌روز کنید.
- ورود دومرحله‌ای وجود ندارد.

## منبع تصویرها

تصویرهای زیر جایگزین موقت‌اند و عکس شرکت نیستند. نشان سایت هم موقت است و از تنظیمات عوض می‌شود.

| فایل | منبع |
|---|---|
| `racks.jpg` | Modern warehouse with pallet rack storage system، Axisadman، CC BY-SA 3.0 |
| `mechanic.jpg` | Close-up of a car mechanic holding a shock absorber، Shixart1985، CC BY 2.0 |
| `brake.jpg` | Disc brakes، Envy fstop، CC BY-SA 4.0 |
| تصویر دسته‌های نمایشی | rawpixel، CC0 |
| `backend/assets/catalog/peugeot-206` | [2004 Peugeot 206 in Onyx Black, front left, 06-08-2025.jpg](https://commons.wikimedia.org/wiki/File:2004_Peugeot_206_in_Onyx_Black,_front_left,_06-08-2025.jpg)، Cutlass، CC0 |
| `backend/assets/catalog/peugeot-pars` | [Peugeot Pars 01 17-6-2023.jpg](https://commons.wikimedia.org/wiki/File:Peugeot_Pars_01_17-6-2023.jpg)، قندون، CC BY-SA 4.0 |
| `backend/assets/catalog/samand` | [Samand LX 311.jpg](https://commons.wikimedia.org/wiki/File:Samand_LX_311.jpg)، Meysam، CC BY-SA 3.0 |
| `backend/assets/catalog/dena` | [IKCO Dena Plus 01 2026-11-21.jpg](https://commons.wikimedia.org/wiki/File:IKCO_Dena_Plus_01_2026-11-21.jpg)، قندون، CC BY-SA 4.0 |
| `backend/assets/catalog/tara` | [IKCO Tara 2026-11-12.jpg](https://commons.wikimedia.org/wiki/File:IKCO_Tara_2026-11-12.jpg)، قندون، CC BY 4.0 |
| `backend/assets/catalog/pride` | [Saipa 132 2024-05-04.jpg](https://commons.wikimedia.org/wiki/File:Saipa_132_2024-05-04.jpg)، قندون، CC BY 4.0 |
| `backend/assets/catalog/tiba` | [SAIPA Tiba.jpg](https://commons.wikimedia.org/wiki/File:SAIPA_Tiba.jpg)، Pal Negyesi، CC BY-SA 4.0 |
| `backend/assets/catalog/quick` | [Saipa Quik 001.jpg](https://commons.wikimedia.org/wiki/File:Saipa_Quik_001.jpg)، قندون، CC BY-SA 4.0 |
| `backend/assets/catalog/shahin` | [Saipa Shahin 01 2023-07-03.jpg](https://commons.wikimedia.org/wiki/File:Saipa_Shahin_01_2023-07-03.jpg)، قندون، CC BY-SA 4.0 |
| `backend/assets/catalog/tondar-90` | [Renault Tondar 90 01 2026-12-05.jpg](https://commons.wikimedia.org/wiki/File:Renault_Tondar_90_01_2026-12-05.jpg)، قندون، CC BY 4.0 |
| `backend/assets/catalog/sandero` | [Moscow, Renault Sandero Stepway, Aug 2025 01.jpg](https://commons.wikimedia.org/wiki/File:Moscow,_Renault_Sandero_Stepway,_Aug_2025_01.jpg)، Retired electrician، CC0 |
| `backend/assets/catalog/arrizo-5` | [Chery Arrizo 5 China 2016-04-19.jpg](https://commons.wikimedia.org/wiki/File:Chery_Arrizo_5_China_2016-04-19.jpg)، Navigator84، CC BY-SA 4.0 |
| `backend/assets/catalog/tiggo-7` | [Chery Tiggo 7 01 China 2017-03-30.jpg](https://commons.wikimedia.org/wiki/File:Chery_Tiggo_7_01_China_2017-03-30.jpg)، Navigator84، CC BY-SA 4.0 |
| `backend/assets/catalog/logo-iran-khodro` | [Iran Khodro symbol.svg](https://commons.wikimedia.org/wiki/File:Iran_Khodro_symbol.svg)، 292Jacob، CC BY-SA 4.0 |
| `backend/assets/catalog/logo-saipa` | [SAIPA-wiki.png](https://commons.wikimedia.org/wiki/File:SAIPA-wiki.png)، Javad rahmani 1980، Public domain |
| نقشهٔ استان‌ها | Natural Earth، مالکیت عمومی |
| قلم | Vazirmatn، SIL OFL |
