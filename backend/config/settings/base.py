from pathlib import Path

import environ
from celery.schedules import crontab

BASE_DIR = Path(__file__).resolve().parent.parent.parent
env = environ.Env()
for candidate in (BASE_DIR.parent / ".env", BASE_DIR / ".env"):
    if candidate.exists():
        environ.Env.read_env(candidate)

SECRET_KEY = env("DJANGO_SECRET_KEY", default="")
DEBUG = False
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=[])
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])

LOCAL_APPS = [
    "apps.common",
    "apps.audit_logs",
    "apps.system_settings",
    "apps.permissions",
    "apps.accounts",
    "apps.employees",
    "apps.customers",
    "apps.brands",
    "apps.categories",
    "apps.vehicles",
    "apps.products",
    "apps.pricing",
    "apps.campaigns",
    "apps.inventory",
    "apps.orders",
    "apps.accounting",
    "apps.finance",
    "apps.payments",
    "apps.checkout",
    "apps.checks",
    "apps.invoices",
    "apps.notifications",
    "apps.integrations",
    "apps.reports",
    "apps.content",
    "apps.seo",
]
INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    "rest_framework",
    "django_filters",
    "drf_spectacular",
    *LOCAL_APPS,
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.audit_logs.middleware.RequestContextMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": ["django.template.context_processors.request"]},
    }
]

DATABASES = {"default": env.db("DATABASE_URL", default="postgres://localhost:5432/simorgh")}
DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)
DATABASES["default"]["CONN_HEALTH_CHECKS"] = True

REDIS_URL = env("REDIS_URL", default="redis://127.0.0.1:6395/0")
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": REDIS_URL,
        "KEY_PREFIX": "simorgh",
    }
}
SESSION_ENGINE = "django.contrib.sessions.backends.db"
SESSION_COOKIE_NAME = "simorgh_session"
SESSION_COOKIE_AGE = env.int("SESSION_AGE_SECONDS", default=60 * 60 * 12)
SESSION_SAVE_EVERY_REQUEST = False
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_NAME = "simorgh_csrf"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_FAILURE_VIEW = "apps.common.views.csrf_failure"

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
     "OPTIONS": {"user_attributes": ("mobile", "full_name")}},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "fa"
TIME_ZONE = env("BUSINESS_TIME_ZONE", default="Asia/Tehran")
USE_I18N = True
USE_TZ = True

STATIC_URL = "/django-static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_ROOT = Path(env("MEDIA_ROOT", default=str(BASE_DIR / "media")))
FILE_UPLOAD_PERMISSIONS = 0o640
MAX_UPLOAD_MB = env.int("MAX_UPLOAD_MB", default=8)
DATA_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
USE_X_ACCEL_REDIRECT = env.bool("USE_X_ACCEL_REDIRECT", default=False)
# Only true behind the bundled Nginx, where the backend port is not published.
TRUST_INTERNAL_REQUESTS = env.bool("TRUST_INTERNAL_REQUESTS", default=False)
FIELD_ENCRYPTION_KEY = env("FIELD_ENCRYPTION_KEY", default="")
PUBLIC_BASE_URL = env("PUBLIC_BASE_URL", default="http://localhost:3100")

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.accounts.authentication.SessionAuthentication401"],
    "DEFAULT_PERMISSION_CLASSES": ["apps.permissions.drf.HasActionPermission"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "apps.common.filters.NormalizedSearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.common.exceptions.api_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "apps.common.throttling.VisitorRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "240/min",
        "user": "900/min",
        "login": "10/min",
        "registration": "10/hour",
        "otp": "5/hour",
        "contact": "10/hour",
        "upload": "60/hour",
        "payment": "20/min",
        "receipt": "20/hour",
        "gateway-test": "10/min",
    },
    "NUM_PROXIES": env.int("NUM_PROXIES", default=1),
    "COERCE_DECIMAL_TO_STRING": True,
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
}
SPECTACULAR_SETTINGS = {
    "TITLE": "Iranian Part Simorgh API",
    "DESCRIPTION": "B2B commerce, sales, inventory, finance and accounting. All money values are Rial strings.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SERVE_PERMISSIONS": ["apps.permissions.drf.IsSuperAdmin"],
    "COMPONENT_SPLIT_REQUEST": True,
    "SCHEMA_PATH_PREFIX": "/api",
    "POSTPROCESSING_HOOKS": ["drf_spectacular.hooks.postprocess_schema_enums", "apps.common.openapi.nullable_labels"],
}

CELERY_BROKER_URL = env("CELERY_BROKER_URL", default="redis://127.0.0.1:6395/1")
CELERY_TASK_IGNORE_RESULT = True
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_TIME_LIMIT = 300
CELERY_TASK_SOFT_TIME_LIMIT = 270
CELERY_TIMEZONE = TIME_ZONE
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BEAT_SCHEDULE = {
    "send-pending-sms": {"task": "apps.notifications.tasks.send_pending_sms", "schedule": 60.0},
    "check-due-reminders": {"task": "apps.checks.tasks.send_due_reminders", "schedule": crontab(hour=9, minute=0)},
    "follow-up-payments": {"task": "apps.checkout.tasks.follow_up_payments", "schedule": 60.0},
    "integration-queue": {"task": "apps.integrations.tasks.process_due_jobs", "schedule": 60.0},
    "integration-inventory": {"task": "apps.integrations.tasks.scheduled_inventory_sync", "schedule": 60.0},
    "clear-sessions": {"task": "apps.accounts.tasks.clear_expired_sessions", "schedule": crontab(hour=3, minute=30)},
}

# Both addresses are printed in PayStar's own integration guide. Nothing outside this list is ever called.
PAYSTAR_BASE_URLS = {"iran": "https://core.paystar.ir/api/pardakht", "abroad": "https://core.paystar.click/api/pardakht"}
PAYSTAR_ALLOWED_HOSTS = ["core.paystar.ir", "core.paystar.click"]
# Lets a local test server stand in for PayStar. Only config.settings.dev and .test may turn it on.
PAYSTAR_ALLOW_LOCAL_STUB = False

# The mock adapter must never be reachable in production.
PARSIAN_ALLOW_MOCK = False

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", default="INFO")},
}
