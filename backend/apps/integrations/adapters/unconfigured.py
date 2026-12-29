from .base import AdapterError, ParsianAdapter

MESSAGE = "رابط رسمی پارسیان هنوز پیاده‌سازی نشده است. نسخه نرم‌افزار، مستندات رسمی و دسترسی آزمایشی لازم است."


class UnconfiguredAdapter(ParsianAdapter):
    """Default. Says honestly that there is no connection instead of pretending."""

    code = "unconfigured"
    label = "اتصال واقعی تنظیم نشده"

    def _fail(self, *args, **kwargs):
        raise AdapterError(MESSAGE)

    health_check = fetch_products = find_document = create_order = update_order = cancel_order = create_delivery = _fail
