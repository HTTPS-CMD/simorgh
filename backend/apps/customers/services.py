from django.contrib.auth.password_validation import validate_password
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.services import close_sessions
from apps.audit_logs.services import audit, snapshot
from apps.common.exceptions import BusinessError
from apps.common.numbering import next_number
from apps.permissions.models import Role, UserRole
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file

from .models import CustomerDocument, CustomerProfile, CustomerType, RegistrationHistory, RegistrationRequest

S = RegistrationRequest.Status
TRANSITIONS = {
    S.PENDING: {S.UNDER_REVIEW, S.APPROVED, S.REJECTED},
    S.UNDER_REVIEW: {S.APPROVED, S.REJECTED, S.PENDING},
    S.APPROVED: {S.SUSPENDED},
    S.REJECTED: {S.UNDER_REVIEW},
    S.SUSPENDED: {S.APPROVED},
}
PROFILE_STATUS = {
    S.PENDING: "pending", S.UNDER_REVIEW: "pending", S.APPROVED: "active", S.REJECTED: "rejected", S.SUSPENDED: "suspended",
}


@transaction.atomic
def register_customer(*, mobile, full_name, password, description="", email="", **profile):
    if User.objects.filter(mobile=mobile).exists():
        raise BusinessError("این شماره موبایل قبلاً ثبت شده است.", fields={"mobile": ["این شماره قبلاً ثبت شده است."]})
    user = User(mobile=mobile, full_name=full_name, email=email, kind=User.Kind.CUSTOMER)
    validate_password(password, user)
    user.set_password(password)
    user.save()
    customer = CustomerProfile.objects.create(user=user, code=next_number("C"), **profile)
    request = RegistrationRequest.objects.create(customer=customer, description=description)
    RegistrationHistory.objects.create(request=request, to_status=S.PENDING, user=user)
    audit("registration.create", request, user=user, new={"business_name": customer.business_name})
    _notify("registration_submitted", customer)
    from apps.notifications.services import notify_staff

    notify_staff("registrations.review", "درخواست همکاری جدید", customer.business_name, "/admin/registrations")
    return customer


def _notify(event, customer, **context):
    from apps.notifications.services import notify

    notify(event, customer.user, {"business_name": customer.business_name, **context})


def add_document(customer, kind, upload, user):
    if customer.documents.count() >= 12:
        raise BusinessError("تعداد مدارک بیش از حد مجاز است.")
    item = store_file(upload, FileAttachment.Kind.CUSTOMER_DOCUMENT, owner=customer.user, user=user)
    document = CustomerDocument.objects.create(customer=customer, kind=kind, file=item)
    audit("customer.document", document, new={"kind": kind})
    return document


@transaction.atomic
def change_registration_status(request_id, to_status, *, user, customer_type="", note="", credit_limit=None):
    from apps.finance.services import change_credit_limit

    request = RegistrationRequest.objects.select_for_update().get(pk=request_id)
    customer = CustomerProfile.objects.select_for_update().get(pk=request.customer_id)
    if to_status not in TRANSITIONS[request.status]:
        raise BusinessError("این تغییر وضعیت مجاز نیست.")
    if to_status in (S.REJECTED, S.SUSPENDED) and not note:
        raise BusinessError("نوشتن دلیل الزامی است.", fields={"note": ["دلیل را بنویسید."]})
    if to_status == S.APPROVED:
        customer_type = customer_type or customer.customer_type
        if not customer_type:
            raise BusinessError("نوع مشتری را مشخص کنید.", fields={"customer_type": ["الزامی است."]})
        set_customer_type(customer, customer_type, user=user)
        if credit_limit and customer_type == CustomerType.CREDIT and credit_limit != customer.account.credit_limit:
            change_credit_limit(customer, credit_limit, user=user, reason="تعیین سقف هنگام تأیید مشتری")
    old = request.status
    request.status = to_status
    request.save()
    customer.status = PROFILE_STATUS[to_status]
    customer.save()
    if to_status in (S.REJECTED, S.SUSPENDED):
        close_sessions(customer.user)
    RegistrationHistory.objects.create(request=request, from_status=old, to_status=to_status, note=note, user=user)
    audit("registration.status", request, old={"status": old}, new={"status": to_status, "customer_type": customer.customer_type},
          summary=note)
    if to_status == S.APPROVED:
        _notify("registration_approved", customer)
    elif to_status == S.REJECTED:
        _notify("registration_rejected", customer)
    return request


def set_customer_type(customer, customer_type, *, user=None):
    from apps.finance.services import end_credit, ensure_account

    if customer_type == CustomerType.CASH and customer.customer_type == CustomerType.CREDIT:
        end_credit(customer, user=user)

    role = Role.objects.get(code=customer_type)
    UserRole.objects.filter(user=customer.user).delete()
    UserRole.objects.create(user=customer.user, role=role)
    old = customer.customer_type
    customer.customer_type = customer_type
    customer.save()
    ensure_account(customer)
    if old != customer_type:
        audit("customer.type", customer, old={"customer_type": old}, new={"customer_type": customer_type})


@transaction.atomic
def update_customer(customer, *, user=None, full_name=None, customer_type=None, **fields):
    old = snapshot(customer) | {"full_name": customer.user.full_name}
    if full_name:
        customer.user.full_name = full_name
        customer.user.save()
    for name, value in fields.items():
        setattr(customer, name, value)
    customer.save()
    if customer_type and customer_type != customer.customer_type:
        if not customer.is_approved:
            raise BusinessError("نوع مشتری هنگام تأیید درخواست تعیین می‌شود.")
        set_customer_type(customer, customer_type, user=user)
    audit("customer.update", customer, old=old, new=snapshot(customer) | {"full_name": customer.user.full_name})
    return customer
