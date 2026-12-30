from django.conf import settings
from django.db.models import Count, Q
from django.http import HttpResponseRedirect
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions, mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounting.models import BankAccount
from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError
from apps.common.text import ascii_digits
from apps.common.viewsets import AuditedModelViewSet, ReadViewSet
from apps.orders.api import PortalMixin
from apps.orders.models import Order
from apps.payments.services import approve_payment, reject_payment
from apps.system_settings.models import FileAttachment
from apps.system_settings.services import store_file

from . import paystar, services
from .banking import BANKS, card_digits, clean_iban, detect_bank, is_valid_card, is_valid_iban
from .models import CARD, PAYSTAR, PaymentCard, PaymentMethod, PaymentTransaction


# ---------------------------------------------------------------- admin
class PaymentMethodSerializer(serializers.ModelSerializer):
    """The two secrets are write-only. Reading tells only whether they are set, and the end of the gateway id."""

    bank_account = serializers.PrimaryKeyRelatedField(queryset=BankAccount.objects.filter(is_active=True), allow_null=True, required=False)
    gateway_id = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=200)
    sign_key = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=300)
    gateway_id_hint = serializers.SerializerMethodField()
    has_sign_key = serializers.SerializerMethodField()
    problems = serializers.SerializerMethodField()
    callback_url = serializers.SerializerMethodField()
    base_urls = serializers.SerializerMethodField()
    limits = serializers.SerializerMethodField()

    class Meta:
        model = PaymentMethod
        fields = ["id", "code", "title", "description", "is_enabled", "sort_order", "min_amount", "max_amount", "bank_account", "server_location",
                  "gateway_id", "sign_key", "gateway_id_hint", "has_sign_key", "problems", "callback_url", "base_urls", "limits"]
        read_only_fields = ["code"]
        extra_kwargs = {"min_amount": {"min_value": 0}, "max_amount": {"min_value": 0}}

    def get_gateway_id_hint(self, obj) -> str:
        value = obj.gateway_id
        return f"••••{value[-4:]}" if len(value) > 6 else ("••••" if value else "")

    def get_has_sign_key(self, obj) -> bool:
        return bool(obj.encrypted_sign_key)

    def get_problems(self, obj) -> list[str]:
        return services.problems(obj)

    def get_callback_url(self, obj) -> str | None:
        return services.callback_url() if obj.code == PAYSTAR else None

    def get_base_urls(self, obj) -> dict | None:
        return settings.PAYSTAR_BASE_URLS if obj.code == PAYSTAR else None

    def get_limits(self, obj) -> list:
        return [None if v is None else str(v) for v in services.limits(obj)]


class PaymentMethodViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = PaymentMethod.objects.select_related("bank_account")
    serializer_class = PaymentMethodSerializer
    permission_code = "payments.settings"
    lookup_field = "code"
    pagination_class = None
    http_method_names = ["get", "patch", "post", "head", "options"]

    def get_throttles(self):
        self.throttle_scope = "gateway-test" if self.action == "test" else None
        return super().get_throttles()

    @extend_schema(request=PaymentMethodSerializer, responses=PaymentMethodSerializer)
    def partial_update(self, request, code=None):
        method = self.get_object()
        data = self.get_serializer(method, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        values = dict(data.validated_data)
        if "bank_account" in values:
            account = values.pop("bank_account")
            values["bank_account_id"] = account.pk if account else None
        services.update_method(method, values, user=request.user)
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(request=None, responses=dict)
    @action(detail=True, methods=["post"])
    def test(self, request, code=None):
        """Checks DNS, network, server IP and the gateway id with the saved settings. No payment is made."""
        method = self.get_object()
        if method.code != PAYSTAR:
            raise BusinessError("این روش به آزمایش اتصال نیاز ندارد.")
        if not method.gateway_id or not method.sign_key:
            raise BusinessError("اول شناسهٔ درگاه و کلید امضا را ذخیره کنید.")
        steps = paystar.diagnose(method.gateway_id, method.sign_key, method.server_location)
        audit("payment_method.test", method, new={"ok": all(s["ok"] for s in steps)}, user=request.user)
        return Response({"ok": all(s["ok"] for s in steps), "steps": steps})


class PaymentCardSerializer(serializers.ModelSerializer):
    bank_name = serializers.SerializerMethodField()
    bank_account_title = serializers.CharField(source="bank_account.title", read_only=True)

    class Meta:
        model = PaymentCard
        fields = ["id", "number", "holder_name", "bank", "bank_name", "iban", "style", "color", "is_active", "instructions", "deadline_minutes",
                  "sort_order", "bank_account", "bank_account_title"]
        extra_kwargs = {"number": {"max_length": 40}, "iban": {"max_length": 40}, "deadline_minutes": {"min_value": 10, "max_value": 10080}, "bank": {"required": False}}

    def get_bank_name(self, obj) -> str:
        return BANKS[obj.bank][0]

    def validate_number(self, value):
        value = card_digits(value)
        if not is_valid_card(value):
            raise serializers.ValidationError("شماره کارت درست نیست. ۱۶ رقم روی کارت را دوباره بررسی کنید.")
        if PaymentCard.objects.filter(number=value).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError("این کارت قبلاً ثبت شده است.")
        return value

    def validate_iban(self, value):
        if not value:
            return ""
        if not is_valid_iban(value):
            raise serializers.ValidationError("شبا درست نیست. IR و ۲۴ رقم بعد از آن را بررسی کنید.")
        return clean_iban(value)

    def validate_color(self, value):
        import re

        if value and not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            raise serializers.ValidationError("کد رنگ معتبر نیست.")
        return value.lower()

    def validate(self, data):
        if "number" in data and not data.get("bank"):
            data["bank"] = detect_bank(data["number"])
        style = data.get("style", getattr(self.instance, "style", "brand"))
        if style == "custom" and not data.get("color", getattr(self.instance, "color", "")):
            raise serializers.ValidationError({"color": ["رنگ کارت را انتخاب کنید."]})
        return data


class CardOrderSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(), min_length=1, max_length=100)


class PaymentCardViewSet(AuditedModelViewSet):
    queryset = PaymentCard.objects.select_related("bank_account")
    serializer_class = PaymentCardSerializer
    permission_code = "payments.settings"
    search_fields = ["number", "holder_name"]

    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        self._stop_without_card()

    def perform_update(self, serializer):
        super().perform_update(serializer)
        self._stop_without_card()

    def _stop_without_card(self):
        """Card-to-card without a card would be an empty choice, so it is switched off together with its last card."""
        method = PaymentMethod.objects.get(code=CARD)
        if method.is_enabled and services.problems(method):
            services.update_method(method, {"is_enabled": False}, user=self.request.user)

    @extend_schema(request=CardOrderSerializer, responses={204: None})
    @action(detail=False, methods=["post"])
    def reorder(self, request):
        data = CardOrderSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        for position, pk in enumerate(data.validated_data["ids"]):
            PaymentCard.objects.filter(pk=pk).update(sort_order=position)
        audit("payment_card.reorder", entity="checkout.PaymentCard", new={"ids": data.validated_data["ids"]}, user=request.user)
        return Response(status=204)

    @extend_schema(responses=dict)
    @action(detail=False, methods=["get"])
    def banks(self, request):
        return Response([{"code": code, "name": name, "prefixes": prefixes} for code, (name, prefixes) in BANKS.items()])


class PaymentTransactionSerializer(serializers.ModelSerializer):
    method_display = serializers.CharField(source="get_method_display")
    status_display = serializers.CharField(source="get_status_display")
    server_location_display = serializers.CharField(source="get_server_location_display")
    order_number = serializers.CharField(source="order.number")
    customer_name = serializers.CharField(source="customer.business_name")
    payment_number = serializers.CharField(source="payment.number", default=None)
    receipt_url = serializers.CharField(source="receipt.url", default=None)
    receipt_type = serializers.CharField(source="receipt.mime_type", default=None)
    reviewed_by_name = serializers.CharField(source="reviewed_by.full_name", default=None)
    is_verified = serializers.SerializerMethodField()

    class Meta:
        model = PaymentTransaction
        fields = ["id", "number", "order", "order_number", "customer", "customer_name", "method", "method_display", "amount", "currency", "status",
                  "status_display", "payment", "payment_number", "tracking_code", "masked_card", "message", "expires_at", "paid_at", "gateway_order_id",
                  "gateway_ref", "server_location", "server_location_display", "raw_response", "needs_attention", "is_verified", "next_check_at", "card_snapshot",
                  "payer_last4", "payer_paid_at", "receipt_url", "receipt_type", "reviewed_by_name", "reviewed_at", "created_at"]

    def get_is_verified(self, obj) -> bool:
        return obj.verified_at is not None


class ReviewNoteSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class TransactionViewSet(ReadViewSet):
    queryset = PaymentTransaction.objects.select_related("order", "customer", "payment", "receipt", "reviewed_by")
    serializer_class = PaymentTransactionSerializer
    permission_map = {"list": "payments.view", "retrieve": "payments.view", "export": "payments.view", "counts": "payments.view", "*": "payments.approve"}
    search_fields = ["number", "order__number", "customer__business_name", "tracking_code", "gateway_ref"]
    filterset_fields = {"status": ["exact"], "method": ["exact"], "needs_attention": ["exact"], "customer": ["exact"], "order": ["exact"], "created_at": ["date__gte", "date__lte"]}
    ordering_fields = ["created_at", "amount"]
    export_name = "transactions"
    export_columns = [("number", "شماره"), ("created_at", "زمان"), ("order.number", "سفارش"), ("customer.business_name", "مشتری"), ("get_method_display", "روش"),
                      ("amount", "مبلغ (ریال)"), ("get_status_display", "وضعیت"), ("tracking_code", "کد پیگیری"), ("gateway_ref", "مرجع درگاه")]

    def _respond(self, pk):
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data)

    @staticmethod
    def _note(request):
        data = ReviewNoteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return data.validated_data["note"]

    def _payment(self):
        item = self.get_object()
        if item.payment_id is None or item.status != "awaiting_review":
            raise BusinessError("این تراکنش در انتظار بررسی نیست.", "not_in_review")
        return item

    @extend_schema(responses=dict)
    @action(detail=False, methods=["get"])
    def counts(self, request):
        return Response(self.queryset.aggregate(awaiting_review=Count("pk", filter=Q(status="awaiting_review")), attention=Count("pk", filter=Q(needs_attention=True, status="pending"))))

    @extend_schema(request=ReviewNoteSerializer, responses=PaymentTransactionSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        item = self._payment()
        approve_payment(item.payment_id, user=request.user, note=self._note(request))
        return self._respond(item.pk)

    @extend_schema(request=ReviewNoteSerializer, responses=PaymentTransactionSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        item = self._payment()
        reject_payment(item.payment_id, user=request.user, note=self._note(request))
        return self._respond(item.pk)

    @extend_schema(request=None, responses=PaymentTransactionSerializer)
    @action(detail=True, methods=["post"])
    def check(self, request, pk=None):
        """Asks PayStar again about a payment whose result is not known yet."""
        item = self.get_object()
        services.check_transaction(item.pk)
        return self._respond(item.pk)

    @extend_schema(request=ReviewNoteSerializer, responses=PaymentTransactionSerializer)
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        item = self.get_object()
        services.give_up(item, user=request.user, note=self._note(request))
        return self._respond(item.pk)


# --------------------------------------------------------------- portal
def _public(item) -> dict:
    """What the customer may know about their own payment."""
    return {
        "id": str(item.public_id), "number": item.number, "order": item.order_id, "order_number": item.order.number, "method": item.method,
        "method_display": item.get_method_display(), "amount": str(item.amount), "status": item.status, "status_display": item.get_status_display(),
        "tracking_code": item.tracking_code, "masked_card": item.masked_card, "message": item.message if item.status != "pending" else "",
        "reference": item.gateway_ref or item.number, "created_at": item.created_at, "expires_at": item.expires_at, "paid_at": item.paid_at,
        "card": item.card_snapshot, "receipt_url": item.receipt.url if item.receipt else None,
        "can_retry": item.status in ("failed", "canceled", "rejected", "expired") and item.order.status in Order.COMMITTED and item.order.amount_due > 0,
    }


class PayBase(PortalMixin, APIView):
    permission_code = "portal.payments"

    def order(self, pk):
        item = Order.objects.filter(customer=self.customer, pk=pk).first()
        if item is None:
            raise exceptions.NotFound("سفارش پیدا نشد.")
        return item

    def transaction(self, public_id):
        item = PaymentTransaction.objects.select_related("order", "receipt").filter(customer=self.customer, public_id=public_id).first()
        if item is None:
            raise exceptions.NotFound("پرداخت پیدا نشد.")
        return item


class PayOrderView(PayBase):
    """Everything the payment page of one order shows."""

    @extend_schema(responses=dict)
    def get(self, request, pk):
        order = self.order(pk)
        try:
            amount, blocked = services.payable_order(order), None
        except BusinessError as exc:
            amount, blocked = order.amount_due, {"code": exc.error_code, "message": exc.message}
        open_item = PaymentTransaction.objects.select_related("order", "receipt").filter(order=order, status__in=PaymentTransaction.OPEN).first()
        methods = [] if blocked else services.available_methods(amount)
        cards = [c.public() for c in PaymentCard.objects.filter(is_active=True, bank_account__is_active=True)] if any(m.code == CARD for m in methods) else []
        return Response({
            "order": {"id": order.pk, "number": order.number, "total": str(order.total), "paid": str(order.paid_amount), "item_count": order.items.count()},
            "amount": str(amount), "blocked": blocked, "open": _public(open_item) if open_item else None,
            "methods": [{"code": m.code, "title": m.title, "description": m.description, "cards": cards if m.code == CARD else []} for m in methods],
        })


class StartSerializer(serializers.Serializer):
    method = serializers.CharField(max_length=20)
    card = serializers.IntegerField(required=False, allow_null=True)


class PayStartView(PayBase):
    throttle_scope = "payment"

    @extend_schema(request=StartSerializer, responses=dict)
    def post(self, request, pk):
        order = self.order(pk)
        data = StartSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        item, url = services.start_payment(order, data.validated_data["method"], user=request.user, card_id=data.validated_data.get("card"))
        return Response({"transaction": _public(item), "redirect_url": url}, status=201)


class PayTransactionView(PayBase):
    @extend_schema(responses=dict)
    def get(self, request, public_id):
        return Response(_public(self.transaction(public_id)))


class PayCheckView(PayBase):
    throttle_scope = "payment"

    @extend_schema(request=None, responses=dict)
    def post(self, request, public_id):
        services.check_transaction(self.transaction(public_id).pk)
        return Response(_public(self.transaction(public_id)))


class ReceiptSerializer(serializers.Serializer):
    receipt = serializers.FileField(required=False, allow_null=True)
    tracking_number = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")
    payer_last4 = serializers.CharField(max_length=8, required=False, allow_blank=True, default="")
    paid_at = serializers.DateTimeField(required=False, allow_null=True)

    def validate_payer_last4(self, value):
        value = ascii_digits(value).strip()
        if value and not (len(value) == 4 and value.isdigit()):
            raise serializers.ValidationError("چهار رقم آخر کارت را وارد کنید.")
        return value


class PayReceiptView(PayBase):
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    throttle_scope = "receipt"

    @extend_schema(request=ReceiptSerializer, responses=dict)
    def post(self, request, public_id):
        item = self.transaction(public_id)
        data = ReceiptSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = dict(data.validated_data)
        if v.get("receipt"):
            v["receipt"] = store_file(v["receipt"], FileAttachment.Kind.RECEIPT, owner=request.user, user=request.user)
        services.submit_receipt(item, user=request.user, **v)
        return Response(_public(self.transaction(public_id)))


class PaystarCallbackView(APIView):
    """PayStar sends the customer's browser here with a form from another site, so there is neither a session nor a CSRF token.

    This is the only route that works like that. It gives nothing away: it asks PayStar itself and then sends the browser to
    the result page, which does need the customer's own session.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = [FormParser, MultiPartParser]

    @extend_schema(exclude=True)
    def post(self, request):
        form = {}
        for key in ("status", "order_id", "ref_num", "transaction_id", "card_number", "hashed_card_number", "tracking_code"):
            values = request.data.getlist(key) if hasattr(request.data, "getlist") else []
            if len(values) > 1 or any(not isinstance(v, str) or len(v) > 200 for v in values):
                return self._go(None)
            if values:
                form[key] = values[0]
        return self._go(services.handle_callback(form))

    @extend_schema(exclude=True)
    def get(self, request):
        return self._go(None)

    @staticmethod
    def _go(item):
        target = f"/portal/pay/result/{item.public_id}" if item else "/portal/orders"
        response = HttpResponseRedirect(f"{settings.PUBLIC_BASE_URL.rstrip('/')}{target}")
        response.status_code = 303
        return response


