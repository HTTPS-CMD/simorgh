from .base import *  # noqa: F403

DEBUG = True
SECRET_KEY = SECRET_KEY or "dev-only-key-not-for-production-0123456789abcdefghijk"  # noqa: F405
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
CSRF_TRUSTED_ORIGINS = ["http://localhost:3100", "http://127.0.0.1:3100"]
PARSIAN_ALLOW_MOCK = True
if stub := env("PAYSTAR_STUB_URL", default=""):  # noqa: F405
    PAYSTAR_ALLOW_LOCAL_STUB = True
    PAYSTAR_BASE_URLS = {"iran": stub, "abroad": stub}
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"].update(  # noqa: F405
    {"anon": "3000/min", "user": "6000/min", "login": "100/min", "registration": "200/hour", "receipt": "500/hour", "payment": "300/min"}
)

# runserver uses a new thread per browser connection; persistent connections would pile up until PostgreSQL refuses more.
DATABASES["default"]["CONN_MAX_AGE"] = 0  # noqa: F405
