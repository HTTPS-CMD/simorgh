# ساختار دیتابیس

جدول‌ها از روی مدل‌ها فهرست شده‌اند. «→» کلید خارجی و «⇄» رابطهٔ چندبه‌چند است.

## تفاوت با نام‌های پرامپت

| موجودیت پرامپت | در این پروژه |
|---|---|
| پیش‌فاکتور، فاکتور، رسید، برگشت، اعتبارنامه | یک جدول `invoices_invoice` با `document_type` |
| FinancialDocument | سند `accounting_journalentry` با `reference` و `source_key` |
| CampaignCustomerGroup | ستون `audience` در جشنواره |
| BankAccount | در اپ `accounting` |

## قاعده‌هایی که خود دیتابیس اجرا می‌کند

- `accounting_journalentry` و ردیف‌هایش پس از قطعی شدن تغییر و حذف نمی‌شوند.
- `audit_logs_auditlog`، `finance_financialtransaction` و `inventory_stockmovement` فقط افزودنی‌اند.
- `invoices_invoice` و ردیف‌هایش پس از صدور تغییر نمی‌کنند.
- موجودی منفی، قیمت منفی و ثبت دوبارهٔ یک رویداد (`source_key` و کلید تکرار) با قید رد می‌شوند.

همهٔ مبلغ‌ها ریال و همهٔ زمان‌ها UTC هستند.

## جدول‌ها

### common

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `common_documentsequence` | id، key، year، last_value | `uniq_sequence_key_year` |

### audit_logs

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `audit_logs_auditlog` | id، user → User، action، module، entity، entity_id، summary، old_value، new_value، ip_address، created_at | - |

### system_settings

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `system_settings_systemsetting` | id، key (یکتا)، value، encrypted_value، updated_at | - |
| `system_settings_fileattachment` | id، kind، file، extension، original_name، mime_type، size، owner → User، uploaded_by → User، created_at | - |
| `system_settings_contactmessage` | id، created_at، updated_at، name، mobile، subject، message، is_handled | - |

### permissions

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `permissions_permission` | id، code (یکتا)، name، module، module_name | - |
| `permissions_role` | id، created_at، updated_at، code (یکتا)، name (یکتا)، description، kind، is_system، permissions ⇄ Permission | - |
| `permissions_rolepermission` | id، role → Role، permission → Permission | `uniq_role_permission` |
| `permissions_userrole` | id، user → User، role → Role | `uniq_user_role` |
| `permissions_userpermission` | id، user → User، permission → Permission | `uniq_user_permission` |

### accounts

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `accounts_user` | id، password، last_login، created_at، updated_at، mobile (یکتا)، full_name، email، kind، is_active، must_change_password | - |
| `accounts_usersession` | id، user → User، session_key (یکتا)، ip_address، user_agent، created_at | - |
| `accounts_passwordresetcode` | id، user → User، code_hash، attempts، expires_at، used_at، created_at | - |

### employees

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `employees_department` | id، code (یکتا)، name (یکتا) | - |
| `employees_employee` | id، created_at، updated_at، user → User (یکتا)، department → Department، personnel_code (یکتا)، job_title | - |

### customers

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `customers_province` | id، code (یکتا)، name (یکتا) | - |
| `customers_customerprofile` | id، created_at، updated_at، user → User (یکتا)، code (یکتا)، customer_type، status، business_name، activity_type، national_id، province → Province، city، address، postal_code، phone، notes، sales_rep → User | - |
| `customers_registrationrequest` | id، created_at، updated_at، customer → CustomerProfile (یکتا)، status، description | - |
| `customers_registrationhistory` | id، request → RegistrationRequest، from_status، to_status، note، user → User، created_at | - |
| `customers_customerdocument` | id، customer → CustomerProfile، kind، file → FileAttachment، created_at | - |

### brands

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `brands_brand` | id، created_at، updated_at، name (یکتا)، slug (یکتا)، country، description، logo → FileAttachment، sort_order، is_active، in_price_menu، price_list_at، import_label | - |

### categories

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `categories_category` | id، created_at، updated_at، parent → Category، name، slug (یکتا)، description، image → FileAttachment، sort_order، is_active | `uniq_category_name` |

### vehicles

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `vehicles_vehiclemanufacturer` | id، created_at، updated_at، name (یکتا)، slug (یکتا)، logo → FileAttachment، sort_order، is_active | - |
| `vehicles_vehiclemodel` | id، created_at، updated_at، manufacturer → VehicleManufacturer، brand، name، slug (یکتا)، image → FileAttachment، year_from، year_to، description، sort_order، is_active، keywords | `uniq_vehicle_name`، `vehicle_years_ordered` |

### products

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `products_product` | id، created_at، updated_at، name، sku (یکتا)، brand → Brand، category → Category، part_type، unit، description، min_order_quantity، status، is_featured، parsian_code (یکتا)، last_inventory_sync، search_text، vehicles ⇄ VehicleModel، technical_code، pack_info، supply | `product_min_order_positive` |
| `products_productbarcode` | id، product → Product، code (یکتا) | - |
| `products_productimage` | id، product → Product، file → FileAttachment، sort_order | - |
| `products_productvehicle` | id، product → Product، vehicle → VehicleModel | `uniq_product_vehicle` |
| `products_importbatch` | id، created_at، updated_at، user → User، filename، status، rows، summary، options | - |

### pricing

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `pricing_productprice` | id، created_at، updated_at، product → Product، tier، amount | `uniq_product_tier`، `product_price_positive` |
| `pricing_customerprice` | id، created_at، updated_at، product → Product، customer → CustomerProfile، amount، valid_until | `uniq_customer_price`، `customer_price_positive` |
| `pricing_pricehistory` | id، product → Product، tier، old_amount، new_amount، reason، user → User، created_at | - |

### campaigns

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `campaigns_campaign` | id، created_at، updated_at، title، description، image → FileAttachment، starts_at، ends_at، audience، scope، min_order_amount، is_active، products ⇄ Product، brands ⇄ Brand، categories ⇄ Category، customers ⇄ CustomerProfile | `campaign_dates_ordered` |
| `campaigns_campaignproduct` | id، campaign → Campaign، product → Product | `uniq_campaign_product` |
| `campaigns_discountrule` | id، campaign → Campaign، kind، value، min_quantity | `uniq_rule_quantity`، `rule_value_valid` |

### inventory

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `inventory_warehouse` | id، created_at، updated_at، code (یکتا)، name، address، is_default، is_active | `one_default_warehouse` |
| `inventory_inventory` | id، created_at، updated_at، product → Product، warehouse → Warehouse، physical، reserved، safety_stock، low_stock_threshold، average_cost | `uniq_inventory`، `reserved_within_physical` |
| `inventory_stockmovement` | id، product → Product، warehouse → Warehouse، movement_type، quantity، physical_after، reserved_after، unit_cost، reference، order → Order، employee → User، description، created_at | - |
| `inventory_stockreservation` | id، created_at، updated_at، order → Order، product → Product، warehouse → Warehouse، quantity، unit_cost، status | - |
| `inventory_inventoryadjustment` | id، number (یکتا)، inventory → Inventory، quantity_before، quantity_after، reason، user → User، created_at | - |

### orders

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `orders_cart` | id، created_at، updated_at، customer → CustomerProfile (یکتا) | - |
| `orders_cartitem` | id، cart → Cart، product → Product، quantity | `uniq_cart_product`، `cart_quantity_positive` |
| `orders_order` | id، created_at، updated_at، number (یکتا)، customer → CustomerProfile، customer_type، status، payment_status، payment_method، source، subtotal، discount_total، tax_rate، tax_total، shipping_cost، total، paid_amount، returned_total، sales_employee → User، finance_employee → User، customer_note، shipping_address، carrier، tracking_code، receiver_name، reject_reason، submitted_at، approved_at، invoiced_at، shipped_at، delivered_at، parsian_sync_status، idempotency_key، created_by → User | `uniq_order_request`، `order_amounts_valid` |
| `orders_orderitem` | id، order → Order، product → Product، name، sku، brand_name، unit، quantity، returned_quantity، list_price، unit_discount، unit_price، line_total، price_source، campaign → Campaign، campaign_title | `uniq_order_product`، `order_item_quantity_valid` |
| `orders_orderstatushistory` | id، order → Order، event، from_status، to_status، note، data، is_internal، user → User، created_at | - |
| `orders_ordernote` | id، order → Order، user → User، text، created_at | - |
| `orders_orderchangerequest` | id، created_at، updated_at، order → Order، kind، items، reason، status، response، created_by → User، reviewer → User، reviewed_at | `one_pending_change_request` |

### accounting

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `accounting_chartofaccount` | id، code (یکتا)، name، account_type، is_system، is_active | - |
| `accounting_bankaccount` | id، created_at، updated_at، title، bank_name، holder_name، account_number، iban، card_number، show_to_customers، is_active | - |
| `accounting_accountingperiod` | id، name (یکتا)، start_date (یکتا)، end_date، is_closed، closed_by → User، closed_at | `period_dates_ordered` |
| `accounting_journalentry` | id، number (یکتا)، date، entry_type، description، reference، source_key (یکتا)، period → AccountingPeriod، status، total، reversal_of → JournalEntry (یکتا)، created_by → User، created_at | - |
| `accounting_journalentryline` | id، entry → JournalEntry، account → ChartOfAccount، customer → CustomerProfile، bank_account → BankAccount، debit، credit، description | `line_one_sided` |

### finance

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `finance_customeraccount` | id، created_at، updated_at، customer → CustomerProfile (یکتا)، opening_balance، total_debit، total_credit، balance، credit_limit | `credit_limit_not_negative` |
| `finance_financialtransaction` | id، account → CustomerAccount، journal_entry → JournalEntry، kind، description، reference، debit، credit، balance_after، created_at | - |
| `finance_creditlimit` | id، account → CustomerAccount، old_limit، new_limit، reason، user → User، created_at | - |
| `finance_creditrequest` | id، created_at، updated_at، customer → CustomerProfile، requested_limit، approved_limit، reason، status، response، reviewer → User، reviewed_at | `one_pending_credit_request` |

### payments

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `payments_payment` | id، created_at، updated_at، number (یکتا)، direction، customer → CustomerProfile، order → Order، method، amount، status، bank_account → BankAccount، counter_account → ChartOfAccount، counterparty، counterparty_account، tracking_number، paid_on، receipt → FileAttachment، description، idempotency_key (یکتا)، created_by → User، reviewed_by → User، reviewed_at، review_note | `payment_amount_positive`، `uniq_active_tracking` |
| `payments_paymentallocation` | id، payment → Payment، order → Order، amount، is_active، created_at | `allocation_positive` |
| `payments_banktransaction` | id، created_at، updated_at، number (یکتا)، transaction_type، amount، transaction_date، bank_account → BankAccount، counterparty، counterparty_account، tracking_number، description، receipt → FileAttachment، customer → CustomerProfile، order → Order، counter_account → ChartOfAccount، payment → Payment (یکتا)، status، created_by → User، reviewed_by → User، review_note | `bank_tx_positive`، `uniq_bank_tracking` |

### checkout

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `checkout_paymentmethod` | id، created_at، updated_at، code (یکتا)، title، description، is_enabled، sort_order، min_amount، max_amount، bank_account → BankAccount، server_location، encrypted_gateway_id، encrypted_sign_key |  |
| `checkout_paymentcard` | id، created_at، updated_at، number، holder_name، bank، iban، style، color، is_active، instructions، deadline_minutes، sort_order، bank_account → BankAccount | `uniq_payment_card` |
| `checkout_paymenttransaction` | id، created_at، updated_at، public_id (یکتا)، number (یکتا)، order → Order، customer → CustomerProfile، method، amount، currency، status، payment → Payment (یکتا)، bank_account → BankAccount، expires_at، paid_at، tracking_code، masked_card، message، gateway_order_id (یکتا)، gateway_ref (یکتا)، encrypted_token، encrypted_callback، server_location، raw_response، verifying_at، verify_sent_at، verified_at، checks، next_check_at، needs_attention، card → PaymentCard، card_snapshot، payer_last4، payer_paid_at، receipt → FileAttachment، reviewed_by → User، reviewed_at | `transaction_amount_positive`، `uniq_open_transaction` |

### checks

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `checks_check` | id، created_at، updated_at، number، sayad_id، amount، bank، branch، issuer_name، due_date، customer → CustomerProfile، order → Order، image → FileAttachment، status، description، payment → Payment (یکتا)، bank_account → BankAccount، reminded_at، created_by → User | `check_amount_positive`، `uniq_live_check` |
| `checks_checkstatushistory` | id، check_document → Check، from_status، to_status، note، user → User، created_at | - |

### invoices

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `invoices_invoice` | id، created_at، updated_at، number (یکتا)، document_type، status، customer → CustomerProfile، order → Order، payment → Payment (یکتا)، original → Invoice، issued_on، company، customer_data، subtotal، discount_total، tax_rate، tax_total، shipping_cost، total، paid_at_issue، note، share_token (یکتا)، share_expires_at، created_by → User | `one_sales_invoice_per_order`، `invoice_total_valid` |
| `invoices_invoiceitem` | id، invoice → Invoice، order_item → OrderItem، name، sku، unit، quantity، list_price، unit_discount، unit_price، line_total | - |

### notifications

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `notifications_notificationtemplate` | id، created_at، updated_at، event (یکتا)، title، body، sms_enabled، in_app_enabled | - |
| `notifications_notification` | id، user → User، title، body، link، read_at، created_at | - |
| `notifications_smsmessage` | id، created_at، updated_at، mobile، user → User، event، text، is_sensitive، status، provider، provider_message_id، attempts، error، sent_at | - |

### integrations

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `integrations_integrationconfig` | id، created_at، updated_at، code (یکتا)، is_enabled، adapter، endpoint، username، encrypted_secret، software_version، timeout_seconds، sync_interval_minutes، max_retries، stock_strategy، apply_inventory، last_health_at، last_health_ok، last_health_message، last_sync_at | - |
| `integrations_integrationmapping` | id، created_at، updated_at، external_code (یکتا)، external_name، product → Product (یکتا)، created_by → User | - |
| `integrations_integrationjob` | id، created_at، updated_at، kind، order → Order، idempotency_key (یکتا)، status، retry_count، next_run_at، started_at، finished_at، last_error | - |
| `integrations_integrationdocumentreference` | id، created_at، updated_at، order → Order، kind، external_id، idempotency_key (یکتا) | - |
| `integrations_integrationlog` | id، job → IntegrationJob، operation، success، message، duration_ms، created_at | - |
| `integrations_synchistory` | id، trigger، success، received، matched، updated، discrepancies، error، user → User، started_at، finished_at | - |
| `integrations_discrepancy` | id، created_at، updated_at، kind، external_code، external_name، product → Product، local_quantity، remote_quantity، note، is_open | `uniq_open_discrepancy` |

### content

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `content_banner` | id، created_at، updated_at، link، starts_at، ends_at، sort_order، is_active، position، title، highlight، subtitle، button_label، image → FileAttachment، mobile_image → FileAttachment، image_only، theme، art | `banner_dates_ordered` |
| `content_notice` | id، created_at، updated_at، link، starts_at، ends_at، sort_order، is_active، text | `notice_dates_ordered` |

### seo

| جدول | ستون‌ها | قیدها |
|---|---|---|
| `seo_seometa` | id، created_at، updated_at، kind، key، title، description، keyword، canonical، noindex، nofollow، in_sitemap، cornerstone، og_title، og_description، og_image → FileAttachment | `seo_meta_unique_target` |
| `seo_redirect` | id، created_at، updated_at، source (یکتا)، target، match، code، is_active، hits، last_hit_at | - |
| `seo_missingpage` | id، path (یکتا)، referrer، hits، first_seen، last_seen | - |
