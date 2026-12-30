from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import SimpleRouter

from apps.accounting import api as accounting
from apps.accounts import api as accounts
from apps.audit_logs.api import AuditLogViewSet
from apps.brands.api import BrandViewSet
from apps.campaigns.api import CampaignViewSet
from apps.categories.api import CategoryViewSet
from apps.checkout import api as checkout
from apps.checks import api as checks
from apps.common.views import HealthView
from apps.content import api as content
from apps.customers import api as customers
from apps.employees import api as employees
from apps.finance import api as finance
from apps.integrations import api as integrations
from apps.inventory import api as inventory
from apps.invoices import api as invoices
from apps.notifications import api as notifications
from apps.orders import api as orders
from apps.payments import api as payments
from apps.permissions import api as permissions
from apps.pricing import api as pricing
from apps.products import api as products
from apps.reports import api as reports
from apps.seo import api as seo
from apps.system_settings import api as settings_api
from apps.vehicles import api as vehicles

admin = SimpleRouter()
for prefix, viewset in {
    "roles": permissions.RoleViewSet, "permissions": permissions.PermissionViewSet, "employees": employees.EmployeeViewSet,
    "departments": employees.DepartmentViewSet, "customers": customers.CustomerViewSet, "registrations": customers.RegistrationViewSet,
    "brands": BrandViewSet, "categories": CategoryViewSet, "manufacturers": vehicles.ManufacturerViewSet, "vehicles": vehicles.VehicleModelViewSet,
    "products": products.ProductViewSet, "customer-prices": pricing.CustomerPriceViewSet, "campaigns": CampaignViewSet,
    "warehouses": inventory.WarehouseViewSet, "inventory": inventory.InventoryViewSet, "stock-movements": inventory.MovementViewSet,
    "reservations": inventory.ReservationViewSet, "orders": orders.OrderViewSet, "change-requests": orders.ChangeRequestViewSet,
    "accounts": finance.AccountViewSet, "credit-requests": finance.CreditRequestViewSet, "payments": payments.PaymentViewSet,
    "payment-methods": checkout.PaymentMethodViewSet, "payment-cards": checkout.PaymentCardViewSet, "transactions": checkout.TransactionViewSet,
    "bank-accounts": accounting.BankAccountViewSet, "bank-transactions": payments.BankTransactionViewSet, "checks": checks.CheckViewSet,
    "chart-of-accounts": accounting.ChartOfAccountViewSet, "journal": accounting.JournalViewSet, "ledger": accounting.LedgerViewSet,
    "periods": accounting.PeriodViewSet, "invoices": invoices.InvoiceViewSet, "notification-templates": notifications.TemplateViewSet,
    "sms": notifications.SmsViewSet, "audit-logs": AuditLogViewSet, "contact-messages": settings_api.ContactMessageViewSet,
    "integration/jobs": integrations.JobViewSet, "integration/mappings": integrations.MappingViewSet,
    "banners": content.BannerViewSet, "notices": content.NoticeViewSet, "seo/redirects": seo.RedirectViewSet, "seo/missing": seo.MissingPageViewSet,
    "integration/discrepancies": integrations.DiscrepancyViewSet, "integration/history": integrations.SyncHistoryViewSet,
}.items():
    admin.register(prefix, viewset, basename=f"admin-{prefix.replace('/', '-')}")

portal = SimpleRouter()
for prefix, viewset in {
    "orders": orders.PortalOrderViewSet, "payments": payments.PortalPaymentViewSet, "invoices": invoices.PortalInvoiceViewSet,
    "checks": checks.PortalCheckViewSet, "transactions": finance.PortalTransactionViewSet, "credit-requests": finance.PortalCreditRequestViewSet,
}.items():
    portal.register(prefix, viewset, basename=f"portal-{prefix}")

shared = SimpleRouter()
shared.register("notifications", notifications.MyNotificationViewSet, basename="notifications")

api = [
    path("health/", HealthView.as_view()),
    path("auth/session/", accounts.SessionView.as_view()),
    path("auth/login/", accounts.LoginView.as_view()),
    path("auth/logout/", accounts.LogoutView.as_view()),
    path("auth/password/", accounts.ChangePasswordView.as_view()),
    path("auth/password-reset/", accounts.PasswordResetRequestView.as_view()),
    path("auth/password-reset/confirm/", accounts.PasswordResetConfirmView.as_view()),
    path("auth/sessions/", accounts.MySessionsView.as_view()),
    path("files/<uuid:pk>/", settings_api.FileView.as_view()),
    path("public/settings/", settings_api.PublicSettingsView.as_view()),
    path("public/contact/", settings_api.ContactCreateView.as_view()),
    path("public/provinces/", customers.ProvinceListView.as_view()),
    path("public/register/", customers.RegisterView.as_view()),
    path("public/taxonomy/", products.PublicTaxonomyView.as_view()),
    path("public/products/", products.PublicProductListView.as_view()),
    path("public/products/<int:pk>/", products.PublicProductDetailView.as_view()),
    path("public/vehicles/<int:pk>/categories/", products.VehicleCategoriesView.as_view()),
    path("public/theme/", settings_api.PublicThemeView.as_view()),
    path("public/home/", content.PublicHomeView.as_view()),
    path("public/seo/", seo.PublicSeoView.as_view()),
    path("public/seo/meta/", seo.PublicSeoMetaView.as_view()),
    path("public/seo/sitemap/", seo.PublicSitemapView.as_view()),
    path("public/seo/redirects/", seo.PublicRedirectsView.as_view()),
    path("public/pay/paystar/callback/", checkout.PaystarCallbackView.as_view()),
    path("public/documents/<str:token>/", invoices.SharedInvoiceView.as_view()),
    path("public/documents/<str:token>/pdf/", invoices.SharedInvoicePdfView.as_view()),
    path("portal/registration/", customers.MyRegistrationView.as_view()),
    path("portal/registration/documents/", customers.MyDocumentView.as_view()),
    path("portal/dashboard/", reports.PortalDashboardView.as_view()),
    path("portal/campaigns/", reports.PortalCampaignsView.as_view()),
    path("portal/products/", products.PortalProductListView.as_view()),
    path("portal/products/export/", products.PortalProductExportView.as_view()),
    path("portal/products/<int:pk>/", products.PortalProductDetailView.as_view()),
    path("portal/cart/", orders.CartView.as_view()),
    path("portal/quote/", orders.QuoteView.as_view()),
    path("portal/finance/", finance.PortalFinanceView.as_view()),
    path("portal/deposit-accounts/", payments.DepositAccountsView.as_view()),
    path("portal/pay/<int:pk>/", checkout.PayOrderView.as_view()),
    path("portal/pay/<int:pk>/start/", checkout.PayStartView.as_view()),
    path("portal/pay/transactions/<uuid:public_id>/", checkout.PayTransactionView.as_view()),
    path("portal/pay/transactions/<uuid:public_id>/check/", checkout.PayCheckView.as_view()),
    path("portal/pay/transactions/<uuid:public_id>/receipt/", checkout.PayReceiptView.as_view()),
    path("portal/", include(portal.urls)),
    path("admin/dashboard/", reports.DashboardView.as_view()),
    path("admin/reports/", reports.ReportListView.as_view()),
    path("admin/reports/<slug:key>/", reports.ReportView.as_view()),
    path("admin/settings/", settings_api.SettingsView.as_view()),
    path("admin/theme/", settings_api.ThemeSettingsView.as_view()),
    path("admin/home-settings/", settings_api.HomeSettingsView.as_view()),
    path("admin/cache/clear/", content.ClearCacheView.as_view()),
    path("admin/seo/", seo.SeoOverviewView.as_view()),
    path("admin/seo/settings/", settings_api.SeoSettingsView.as_view()),
    path("admin/seo/items/", seo.SeoItemsView.as_view()),
    path("admin/seo/item/", seo.SeoItemView.as_view()),
    path("admin/seo/indexnow/", seo.IndexNowView.as_view()),
    path("admin/uploads/", settings_api.PublicImageUploadView.as_view()),
    path("admin/products/<int:pk>/prices/", pricing.ProductPriceView.as_view()),
    path("admin/inventory/receive/", inventory.ReceiveView.as_view()),
    path("admin/inventory/issue/", inventory.IssueView.as_view()),
    path("admin/inventory/adjust/", inventory.AdjustView.as_view()),
    path("admin/orders/quote/", orders.StaffQuoteView.as_view()),
    path("admin/integration/", integrations.IntegrationStatusView.as_view()),
    path("admin/integration/health/", integrations.IntegrationHealthView.as_view()),
    path("admin/integration/sync/", integrations.InventorySyncView.as_view()),
    path("admin/integration/backlog/", integrations.BacklogView.as_view()),
    path("admin/", include(admin.urls)),
    path("", include(shared.urls)),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path("docs/", SpectacularSwaggerView.as_view(url_name="schema")),
]
urlpatterns = [path("api/", include(api))]
