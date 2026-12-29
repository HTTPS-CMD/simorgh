"""event: (title, default body, variables the template may use). No amounts, passwords or balances in SMS."""

EVENTS = {
    "registration_submitted": ("ثبت درخواست همکاری", "{business_name} گرامی، درخواست همکاری شما ثبت شد و در حال بررسی است.", ["business_name"]),
    "registration_approved": ("تأیید حساب", "{business_name} گرامی، حساب شما تأیید شد. اکنون می‌توانید سفارش ثبت کنید.", ["business_name"]),
    "registration_rejected": ("رد درخواست همکاری", "{business_name} گرامی، درخواست همکاری شما پذیرفته نشد. برای جزئیات وارد حساب شوید.", ["business_name"]),
    "order_submitted": ("ثبت سفارش", "سفارش {order} ثبت شد و در انتظار بررسی فروش است.", ["order"]),
    "order_approved": ("تأیید سفارش", "سفارش {order} تأیید شد.", ["order"]),
    "order_rejected": ("رد سفارش", "سفارش {order} تأیید نشد. جزئیات در پنل شما.", ["order"]),
    "payment_requested": ("درخواست پرداخت", "سفارش {order} آمادهٔ پرداخت است. لطفاً پرداخت را در پنل ثبت کنید.", ["order"]),
    "payment_submitted": ("ثبت پرداخت جدید", "پرداخت {payment} ثبت شد و در انتظار تأیید مالی است.", ["payment"]),
    "payment_approved": ("تأیید پرداخت", "پرداخت {payment} تأیید شد.", ["payment"]),
    "payment_rejected": ("رد پرداخت", "پرداخت {payment} تأیید نشد. جزئیات در پنل شما.", ["payment"]),
    "order_preparing": ("آماده‌سازی سفارش", "سفارش {order} در حال آماده‌سازی است.", ["order"]),
    "order_shipped": ("ارسال سفارش", "سفارش {order} ارسال شد.", ["order"]),
    "order_delivered": ("تحویل سفارش", "سفارش {order} تحویل شد. از همکاری شما سپاسگزاریم.", ["order"]),
    "order_cancelled": ("لغو سفارش", "سفارش {order} لغو شد.", ["order"]),
    "order_change_reviewed": ("بررسی درخواست تغییر", "درخواست تغییر سفارش {order} {result} شد.", ["order", "result"]),
    "check_reminder": ("یادآوری سررسید چک", "یادآوری: سررسید چک {check_number} تاریخ {due_date} است.", ["check_number", "due_date"]),
    "credit_limit_changed": ("تغییر سقف اعتبار", "{business_name} گرامی، سقف اعتبار شما به‌روزرسانی شد. جزئیات در پنل شما.", ["business_name"]),
    "invoice_link": ("ارسال لینک فاکتور", "فاکتور {invoice}: {link}", ["invoice", "link"]),
}
