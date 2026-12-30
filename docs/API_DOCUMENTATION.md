# مستندات API

سند کامل و آزمایش‌پذیر (Swagger) در `/api/docs/` و فایل OpenAPI در `/api/schema/` است. فهرست پایین از همان تولید شده و 343 عملیات دارد.

## قراردادها

- **نشست:** `GET /api/auth/session/` کوکی CSRF را می‌دهد. هر درخواست نوشتنی سربرگ `X-CSRFToken` لازم دارد. پس از `POST /api/auth/login/` کوکی نشست تنظیم می‌شود.
- **خطا:** `{"code": "...", "message": "متن فارسی", "fields": {"نام فیلد": ["..."]}}`
  401 یعنی وارد نشده، 403 یعنی مجوز ندارد، 404 یعنی نیست یا مال این کاربر نیست، 409 یعنی تکراری، 429 یعنی بیش از حد.
- **پول:** رشته و به ریال، مثل `"1524000"`. **تاریخ:** ISO 8601 و UTC.
- **فهرست:** `page`، `page_size` (تا ۱۰۰)، `search`، `ordering` و فیلترهای هر مسیر. پاسخ: `count`، `next`، `previous`، `results`.
- **تکرار امن:** سفارش، پرداخت و سند حسابداری سربرگ `Idempotency-Key` می‌پذیرند؛ ارسال دوباره رکورد تازه نمی‌سازد.
- **بخش‌ها:** `public` بدون ورود، `portal` برای مشتری، `admin` برای کارکنان با مجوز ([RBAC_MATRIX](RBAC_MATRIX.md)).
- **کش سایت:** `POST /cache/clear` (خارج از `/api`) در خود Next اجرا می‌شود، مجوز را از `admin/cache/clear/` می‌پرسد و سپس همهٔ صفحه‌های ذخیره‌شده را دور می‌ریزد.
- **تحلیل سئو:** `POST admin/seo/item/` پیش‌نویس را امتیاز می‌دهد و چیزی ذخیره نمی‌کند؛ ذخیره با `PUT` است.

## مسیرها

**admin/accounts**

- `GET` `/api/admin/accounts/`
- `GET` `/api/admin/accounts/{id}/`
- `POST` `/api/admin/accounts/{id}/credit-limit/`
- `POST` `/api/admin/accounts/{id}/opening-balance/`
- `GET` `/api/admin/accounts/{id}/transactions/`
- `GET` `/api/admin/accounts/export/`

**admin/audit-logs**

- `GET` `/api/admin/audit-logs/`
- `GET` `/api/admin/audit-logs/{id}/`
- `GET` `/api/admin/audit-logs/export/`

**admin/bank-accounts**

- `GET POST` `/api/admin/bank-accounts/`
- `GET PATCH DELETE` `/api/admin/bank-accounts/{id}/`
- `GET` `/api/admin/bank-accounts/export/`

**admin/bank-transactions**

- `GET POST` `/api/admin/bank-transactions/`
- `GET` `/api/admin/bank-transactions/{id}/`
- `POST` `/api/admin/bank-transactions/{id}/reject/`
- `POST` `/api/admin/bank-transactions/{id}/verify/`
- `GET` `/api/admin/bank-transactions/export/`

**admin/brands**

- `GET POST` `/api/admin/brands/`
- `GET PATCH DELETE` `/api/admin/brands/{id}/`
- `GET` `/api/admin/brands/export/`

**admin/campaigns**

- `GET POST` `/api/admin/campaigns/`
- `GET PATCH DELETE` `/api/admin/campaigns/{id}/`
- `GET` `/api/admin/campaigns/export/`

**admin/categories**

- `GET POST` `/api/admin/categories/`
- `GET PATCH DELETE` `/api/admin/categories/{id}/`
- `GET` `/api/admin/categories/export/`

**admin/change-requests**

- `GET` `/api/admin/change-requests/`
- `GET` `/api/admin/change-requests/{id}/`
- `POST` `/api/admin/change-requests/{id}/review/`
- `GET` `/api/admin/change-requests/export/`

**admin/chart-of-accounts**

- `GET POST` `/api/admin/chart-of-accounts/`
- `GET PATCH DELETE` `/api/admin/chart-of-accounts/{id}/`
- `GET` `/api/admin/chart-of-accounts/export/`

**admin/checks**

- `GET POST` `/api/admin/checks/`
- `GET` `/api/admin/checks/{id}/`
- `POST` `/api/admin/checks/{id}/status/`
- `GET` `/api/admin/checks/export/`

**admin/contact-messages**

- `GET` `/api/admin/contact-messages/`
- `GET PATCH` `/api/admin/contact-messages/{id}/`
- `GET` `/api/admin/contact-messages/export/`

**admin/credit-requests**

- `GET` `/api/admin/credit-requests/`
- `GET` `/api/admin/credit-requests/{id}/`
- `POST` `/api/admin/credit-requests/{id}/review/`
- `GET` `/api/admin/credit-requests/export/`

**admin/customer-prices**

- `GET POST` `/api/admin/customer-prices/`
- `GET PATCH DELETE` `/api/admin/customer-prices/{id}/`
- `GET` `/api/admin/customer-prices/export/`

**admin/customers**

- `GET POST` `/api/admin/customers/`
- `GET PATCH` `/api/admin/customers/{id}/`
- `GET` `/api/admin/customers/{id}/documents/`
- `GET` `/api/admin/customers/export/`

**admin/dashboard**

- `GET` `/api/admin/dashboard/`

**admin/departments**

- `GET POST` `/api/admin/departments/`
- `GET PATCH DELETE` `/api/admin/departments/{id}/`
- `GET` `/api/admin/departments/export/`

**admin/employees**

- `GET POST` `/api/admin/employees/`
- `GET PATCH` `/api/admin/employees/{id}/`
- `POST` `/api/admin/employees/{id}/reset-password/`
- `GET` `/api/admin/employees/export/`

**admin/integration**

- `GET PATCH` `/api/admin/integration/`
- `POST` `/api/admin/integration/backlog/`
- `GET` `/api/admin/integration/discrepancies/`
- `GET` `/api/admin/integration/discrepancies/{id}/`
- `GET` `/api/admin/integration/discrepancies/export/`
- `POST` `/api/admin/integration/health/`
- `GET` `/api/admin/integration/history/`
- `GET` `/api/admin/integration/history/{id}/`
- `GET` `/api/admin/integration/history/export/`
- `GET` `/api/admin/integration/jobs/`
- `GET` `/api/admin/integration/jobs/{id}/`
- `POST` `/api/admin/integration/jobs/{id}/retry/`
- `GET` `/api/admin/integration/jobs/export/`
- `GET POST` `/api/admin/integration/mappings/`
- `GET PATCH DELETE` `/api/admin/integration/mappings/{id}/`
- `GET` `/api/admin/integration/mappings/export/`
- `POST` `/api/admin/integration/sync/`

**admin/inventory**

- `GET` `/api/admin/inventory/`
- `GET PATCH` `/api/admin/inventory/{id}/`
- `POST` `/api/admin/inventory/adjust/`
- `GET` `/api/admin/inventory/export/`
- `POST` `/api/admin/inventory/issue/`
- `POST` `/api/admin/inventory/receive/`

**admin/invoices**

- `GET POST` `/api/admin/invoices/`
- `GET` `/api/admin/invoices/{id}/`
- `POST` `/api/admin/invoices/{id}/credit-note/`
- `GET` `/api/admin/invoices/{id}/pdf/`
- `POST` `/api/admin/invoices/{id}/return/`
- `POST` `/api/admin/invoices/{id}/share/`
- `GET` `/api/admin/invoices/export/`

**admin/journal**

- `GET POST` `/api/admin/journal/`
- `GET` `/api/admin/journal/{id}/`
- `POST` `/api/admin/journal/{id}/reverse/`
- `GET` `/api/admin/journal/export/`

**admin/ledger**

- `GET` `/api/admin/ledger/`
- `GET` `/api/admin/ledger/{id}/`
- `GET` `/api/admin/ledger/export/`

**admin/manufacturers**

- `GET POST` `/api/admin/manufacturers/`
- `GET PATCH DELETE` `/api/admin/manufacturers/{id}/`
- `GET` `/api/admin/manufacturers/export/`

**admin/notification-templates**

- `GET` `/api/admin/notification-templates/`
- `GET PATCH` `/api/admin/notification-templates/{id}/`
- `GET` `/api/admin/notification-templates/export/`

**admin/orders**

- `GET POST` `/api/admin/orders/`
- `GET` `/api/admin/orders/{id}/`
- `POST` `/api/admin/orders/{id}/advance/`
- `POST` `/api/admin/orders/{id}/approve/`
- `POST` `/api/admin/orders/{id}/cancel/`
- `POST` `/api/admin/orders/{id}/notes/`
- `POST` `/api/admin/orders/{id}/reject/`
- `POST` `/api/admin/orders/{id}/submit/`
- `POST` `/api/admin/orders/{id}/use-credit/`
- `GET` `/api/admin/orders/counts/`
- `GET` `/api/admin/orders/export/`
- `POST` `/api/admin/orders/quote/`

**admin/payment-cards**

- `GET POST` `/api/admin/payment-cards/`
- `GET PATCH DELETE` `/api/admin/payment-cards/{id}/`
- `GET` `/api/admin/payment-cards/banks/`
- `GET` `/api/admin/payment-cards/export/`
- `POST` `/api/admin/payment-cards/reorder/`

**admin/payment-methods**

- `GET` `/api/admin/payment-methods/`
- `GET PATCH` `/api/admin/payment-methods/{code}/`
- `POST` `/api/admin/payment-methods/{code}/test/`

**admin/transactions**

- `GET` `/api/admin/transactions/`
- `GET` `/api/admin/transactions/{id}/`
- `POST` `/api/admin/transactions/{id}/approve/`
- `POST` `/api/admin/transactions/{id}/check/`
- `POST` `/api/admin/transactions/{id}/close/`
- `POST` `/api/admin/transactions/{id}/reject/`
- `GET` `/api/admin/transactions/counts/`
- `GET` `/api/admin/transactions/export/`

**portal/pay**

- `GET` `/api/portal/pay/{id}/`
- `POST` `/api/portal/pay/{id}/start/`
- `GET` `/api/portal/pay/transactions/{public_id}/`
- `POST` `/api/portal/pay/transactions/{public_id}/check/`
- `POST` `/api/portal/pay/transactions/{public_id}/receipt/`
- `POST` `/api/public/pay/paystar/callback/` (بازگشت از درگاه؛ در OpenAPI نیست)

**admin/payments**

- `GET POST` `/api/admin/payments/`
- `GET` `/api/admin/payments/{id}/`
- `POST` `/api/admin/payments/{id}/allocate/`
- `POST` `/api/admin/payments/{id}/approve/`
- `POST` `/api/admin/payments/{id}/reject/`
- `POST` `/api/admin/payments/{id}/reverse/`
- `GET` `/api/admin/payments/export/`

**admin/periods**

- `GET POST` `/api/admin/periods/`
- `POST` `/api/admin/periods/{id}/close/`
- `POST` `/api/admin/periods/{id}/reopen/`

**admin/permissions**

- `GET` `/api/admin/permissions/`

**admin/products**

- `GET POST` `/api/admin/products/`
- `GET PATCH DELETE` `/api/admin/products/{id}/`
- `GET PUT` `/api/admin/products/{id}/prices/`
- `GET` `/api/admin/products/export/`
- `POST` `/api/admin/products/import/{batch_id}/commit/`
- `POST` `/api/admin/products/import/preview/`
- `GET` `/api/admin/products/import/template/`

**admin/registrations**

- `GET` `/api/admin/registrations/`
- `GET` `/api/admin/registrations/{id}/`
- `POST` `/api/admin/registrations/{id}/status/`
- `GET` `/api/admin/registrations/export/`

**admin/reports**

- `GET` `/api/admin/reports/`
- `GET` `/api/admin/reports/{key}/`

**admin/reservations**

- `GET` `/api/admin/reservations/`
- `GET` `/api/admin/reservations/{id}/`
- `GET` `/api/admin/reservations/export/`

**admin/roles**

- `GET POST` `/api/admin/roles/`
- `GET PATCH DELETE` `/api/admin/roles/{id}/`
- `GET` `/api/admin/roles/export/`

**admin/settings**

- `GET PATCH` `/api/admin/settings/`

**admin/sms**

- `GET` `/api/admin/sms/`
- `GET` `/api/admin/sms/{id}/`
- `POST` `/api/admin/sms/{id}/retry/`
- `GET` `/api/admin/sms/export/`

**admin/stock-movements**

- `GET` `/api/admin/stock-movements/`
- `GET` `/api/admin/stock-movements/{id}/`
- `GET` `/api/admin/stock-movements/export/`

**admin/uploads**

- `POST` `/api/admin/uploads/`

**admin/vehicles**

- `GET POST` `/api/admin/vehicles/`
- `GET PATCH DELETE` `/api/admin/vehicles/{id}/`
- `GET` `/api/admin/vehicles/export/`

**admin/warehouses**

- `GET POST` `/api/admin/warehouses/`
- `GET PATCH DELETE` `/api/admin/warehouses/{id}/`
- `GET` `/api/admin/warehouses/export/`

**auth**

- `POST` `/api/auth/login/`
- `POST` `/api/auth/logout/`
- `POST` `/api/auth/password/`
- `POST` `/api/auth/password-reset/`
- `POST` `/api/auth/password-reset/confirm/`
- `GET` `/api/auth/session/`
- `GET DELETE` `/api/auth/sessions/`

**files**

- `GET` `/api/files/{id}/`

**health**

- `GET` `/api/health/`

**notifications**

- `GET` `/api/notifications/`
- `POST` `/api/notifications/{id}/read/`
- `POST` `/api/notifications/read-all/`

**portal/campaigns**

- `GET` `/api/portal/campaigns/`

**portal/cart**

- `GET PUT DELETE` `/api/portal/cart/`

**portal/checks**

- `GET` `/api/portal/checks/`
- `GET` `/api/portal/checks/{id}/`
- `GET` `/api/portal/checks/export/`

**portal/credit-requests**

- `GET POST` `/api/portal/credit-requests/`
- `GET` `/api/portal/credit-requests/{id}/`
- `GET` `/api/portal/credit-requests/export/`

**portal/dashboard**

- `GET` `/api/portal/dashboard/`

**portal/deposit-accounts**

- `GET` `/api/portal/deposit-accounts/`

**portal/finance**

- `GET` `/api/portal/finance/`

**portal/invoices**

- `GET` `/api/portal/invoices/`
- `GET` `/api/portal/invoices/{id}/`
- `GET` `/api/portal/invoices/{id}/pdf/`
- `GET` `/api/portal/invoices/export/`

**portal/orders**

- `GET POST` `/api/portal/orders/`
- `GET` `/api/portal/orders/{id}/`
- `POST` `/api/portal/orders/{id}/cancel/`
- `POST` `/api/portal/orders/{id}/change-requests/`
- `POST` `/api/portal/orders/{id}/submit/`
- `POST` `/api/portal/orders/{id}/use-credit/`
- `GET` `/api/portal/orders/export/`

**portal/payments**

- `GET POST` `/api/portal/payments/`
- `GET` `/api/portal/payments/{id}/`
- `GET` `/api/portal/payments/export/`

**portal/products**

- `GET` `/api/portal/products/`
- `GET` `/api/portal/products/export/`
- `GET` `/api/portal/products/{id}/`

**portal/quote**

- `POST` `/api/portal/quote/`

**portal/registration**

- `GET` `/api/portal/registration/`
- `POST` `/api/portal/registration/documents/`

**portal/transactions**

- `GET` `/api/portal/transactions/`
- `GET` `/api/portal/transactions/{id}/`
- `GET` `/api/portal/transactions/export/`

**public/contact**

- `POST` `/api/public/contact/`

**public/documents**

- `GET` `/api/public/documents/{token}/`
- `GET` `/api/public/documents/{token}/pdf/`

**public/products**

- `GET` `/api/public/products/`
- `GET` `/api/public/products/{id}/`

**public/provinces**

- `GET` `/api/public/provinces/`

**public/register**

- `POST` `/api/public/register/`

**public/settings**

- `GET` `/api/public/settings/`

**public/taxonomy**

- `GET` `/api/public/taxonomy/`

**public/vehicles**

- `GET` `/api/public/vehicles/{id}/categories/`

**admin/banners**

- `GET POST` `/api/admin/banners/`
- `GET PATCH DELETE` `/api/admin/banners/{id}/`
- `GET` `/api/admin/banners/export/`

**admin/cache**

- `POST` `/api/admin/cache/clear/`

**admin/home-settings**

- `GET PATCH` `/api/admin/home-settings/`

**admin/notices**

- `GET POST` `/api/admin/notices/`
- `GET PATCH DELETE` `/api/admin/notices/{id}/`
- `GET` `/api/admin/notices/export/`

**admin/seo**

- `GET` `/api/admin/seo/`
- `POST` `/api/admin/seo/indexnow/`
- `GET POST PUT` `/api/admin/seo/item/`
- `GET` `/api/admin/seo/items/`
- `GET` `/api/admin/seo/missing/`
- `GET DELETE` `/api/admin/seo/missing/{id}/`
- `GET` `/api/admin/seo/missing/export/`
- `GET POST` `/api/admin/seo/redirects/`
- `GET PATCH DELETE` `/api/admin/seo/redirects/{id}/`
- `GET` `/api/admin/seo/redirects/export/`
- `GET PATCH` `/api/admin/seo/settings/`

**public/home**

- `GET` `/api/public/home/`

**public/seo**

- `GET` `/api/public/seo/`
- `GET` `/api/public/seo/meta/`
- `GET POST` `/api/public/seo/redirects/`
- `GET` `/api/public/seo/sitemap/`

**public/theme**

- `GET` `/api/public/theme/`

**admin/theme**

- `GET PATCH` `/api/admin/theme/`
