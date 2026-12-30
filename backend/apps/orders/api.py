from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import BusinessError
from apps.common.text import ascii_digits
from apps.common.viewsets import ReadViewSet
from apps.customers.models import CustomerProfile, CustomerType
from apps.customers.selectors import approved_customer
from apps.permissions.services import has_permission
from apps.pricing.services import catalog_prices, quote
from apps.products.models import Product
from apps.products.selectors import product_queryset, with_stock

from . import services
from .models import Cart, Order, OrderChangeRequest, OrderItem, OrderNote, OrderStatusHistory


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["id", "product", "name", "sku", "brand_name", "unit", "quantity", "returned_quantity", "list_price", "unit_discount",
                  "unit_price", "line_total", "campaign_title"]


class ChangeRequestSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    order_number = serializers.CharField(source="order.number", read_only=True)
    customer_name = serializers.CharField(source="order.customer.business_name", read_only=True)

    class Meta:
        model = OrderChangeRequest
        fields = ["id", "order", "order_number", "customer_name", "kind", "kind_display", "items", "reason", "status", "status_display",
                  "response", "reviewed_at", "created_at"]


class HistorySerializer(serializers.ModelSerializer):
    from_status_display = serializers.SerializerMethodField()
    to_status_display = serializers.SerializerMethodField()
    user_name = serializers.CharField(source="user.full_name", default=None)

    class Meta:
        model = OrderStatusHistory
        fields = ["id", "event", "from_status", "from_status_display", "to_status", "to_status_display", "note", "data", "user_name", "created_at"]

    def get_from_status_display(self, obj) -> str:
        return Order.Status(obj.from_status).label if obj.from_status else ""

    def get_to_status_display(self, obj) -> str:
        return Order.Status(obj.to_status).label if obj.to_status else ""


class PortalHistorySerializer(HistorySerializer):
    class Meta(HistorySerializer.Meta):
        fields = [f for f in HistorySerializer.Meta.fields if f not in ("user_name", "data")]


class OrderListSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display")
    payment_status_display = serializers.CharField(source="get_payment_status_display")
    payment_method_display = serializers.CharField(source="get_payment_method_display")
    item_count = serializers.SerializerMethodField()

    def get_item_count(self, obj) -> int:
        annotated = getattr(obj, "item_count", None)
        return len(obj.items.all()) if annotated is None else annotated

    class Meta:
        model = Order
        fields = ["id", "number", "status", "status_display", "payment_status", "payment_status_display", "payment_method",
                  "payment_method_display", "total", "paid_amount", "item_count", "submitted_at", "created_at"]


class PortalOrderSerializer(OrderListSerializer):
    items = OrderItemSerializer(many=True)
    history = serializers.SerializerMethodField()
    change_requests = ChangeRequestSerializer(many=True)
    amount_due = serializers.DecimalField(20, 0)
    invoices = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = [*OrderListSerializer.Meta.fields, "subtotal", "discount_total", "tax_rate", "tax_total", "shipping_cost", "returned_total",
                  "amount_due", "customer_note", "shipping_address", "carrier", "tracking_code", "receiver_name", "reject_reason",
                  "approved_at", "invoiced_at", "shipped_at", "delivered_at", "items", "history", "change_requests", "invoices"]

    def get_history(self, obj) -> list:
        return PortalHistorySerializer([h for h in obj.history.all() if not h.is_internal], many=True).data

    def get_invoices(self, obj) -> list:
        return [{"id": i.pk, "number": i.number, "type": i.document_type, "type_display": i.get_document_type_display(), "status": i.status,
                 "total": str(i.total), "issued_on": i.issued_on} for i in obj.invoices.all()]


class NoteSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = OrderNote
        fields = ["id", "text", "user_name", "created_at"]


class StaffOrderListSerializer(OrderListSerializer):
    customer_name = serializers.CharField(source="customer.business_name")
    customer_type_display = serializers.CharField(source="get_customer_type_display")
    sales_employee_name = serializers.CharField(source="sales_employee.full_name", default=None)
    parsian_sync_status_display = serializers.CharField(source="get_parsian_sync_status_display")
    pending_changes = serializers.IntegerField(default=0)

    class Meta(OrderListSerializer.Meta):
        fields = [*OrderListSerializer.Meta.fields, "customer", "customer_name", "customer_type", "customer_type_display", "source",
                  "sales_employee_name", "parsian_sync_status", "parsian_sync_status_display", "pending_changes"]


class StaffOrderSerializer(PortalOrderSerializer):
    customer_name = serializers.CharField(source="customer.business_name")
    customer_code = serializers.CharField(source="customer.code")
    customer_mobile = serializers.CharField(source="customer.user.mobile")
    customer_type_display = serializers.CharField(source="get_customer_type_display")
    sales_employee_name = serializers.CharField(source="sales_employee.full_name", default=None)
    finance_employee_name = serializers.CharField(source="finance_employee.full_name", default=None)
    parsian_sync_status_display = serializers.CharField(source="get_parsian_sync_status_display")
    notes = serializers.SerializerMethodField()
    stock = serializers.SerializerMethodField()
    credit = serializers.SerializerMethodField()

    class Meta(PortalOrderSerializer.Meta):
        fields = [*PortalOrderSerializer.Meta.fields, "customer", "customer_name", "customer_code", "customer_mobile", "customer_type",
                  "customer_type_display", "source", "sales_employee_name", "finance_employee_name", "parsian_sync_status",
                  "parsian_sync_status_display", "notes", "stock", "credit"]

    def _can(self, code):
        return has_permission(self.context["request"].user, code)

    def get_history(self, obj) -> list:
        return HistorySerializer(obj.history.all(), many=True).data

    def get_notes(self, obj) -> list:
        return NoteSerializer(obj.notes.all(), many=True).data if self._can("orders.notes") else []

    def get_stock(self, obj) -> dict:
        """Current sellable quantity per product, for the sales review."""
        if not self._can("inventory.view"):
            return {}
        ids = [i.product_id for i in obj.items.all()]
        return {str(p.pk): p.available_quantity for p in with_stock(Product.objects.filter(pk__in=ids))}

    def get_credit(self, obj) -> dict | None:
        """Sales only sees whether the order fits; the figures need the credit permission."""
        from apps.finance.services import credit_summary

        summary = credit_summary(obj.customer, obj.pk)
        fits = obj.customer.customer_type == CustomerType.CREDIT and summary["credit_limit"] > 0 and summary["exposure"] + obj.total <= summary["credit_limit"]
        if self._can("credits.view"):
            return {"fits": fits, "limit": str(summary["credit_limit"]), "used": str(summary["used_credit"]), "available": str(summary["available_credit"])}
        return {"fits": fits}


LIST_COUNTS = {"item_count": Count("items", distinct=True)}
DETAIL_PREFETCH = ("items", "history__user", "change_requests", "invoices", "notes__user")


class LineSerializer(serializers.Serializer):
    product = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, max_value=1_000_000)


class OrderCreateSerializer(serializers.Serializer):
    items = LineSerializer(many=True, required=False)
    payment_method = serializers.ChoiceField(Order.PaymentMethod.choices, default="cash")
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    address = serializers.CharField(max_length=600, required=False, allow_blank=True)
    source = serializers.ChoiceField(["portal", "quick"], default="portal")
    draft = serializers.BooleanField(default=False)


class StaffOrderCreateSerializer(OrderCreateSerializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=CustomerProfile.objects.all())


class ReasonSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class ChangeCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(OrderChangeRequest.Kind.choices)
    items = serializers.ListField(child=serializers.DictField(child=serializers.IntegerField(min_value=0, max_value=1_000_000)), required=False)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate_items(self, items):
        if any("product" not in i for i in items):
            raise serializers.ValidationError("کالا مشخص نیست.")
        return items


def idempotency_key(request):
    return request.headers.get("Idempotency-Key", "")[:80] or None


class PortalMixin:
    permission_code = "portal.orders"

    @property
    def customer(self):
        if not hasattr(self, "_customer"):
            self._customer = approved_customer(self.request.user)
            if self._customer is None:
                raise exceptions.PermissionDenied("حساب شما هنوز تأیید نشده است.")
        return self._customer


class PortalOrderViewSet(PortalMixin, ReadViewSet):
    queryset = Order.objects.none()
    http_method_names = ["get", "post"]
    search_fields = ["number", "items__name", "items__sku"]
    filterset_fields = {"status": ["exact", "in"], "payment_status": ["exact"], "created_at": ["date__gte", "date__lte"]}
    ordering_fields = ["created_at", "total"]
    export_name = "orders"
    export_columns = [("number", "شماره"), ("submitted_at", "تاریخ"), ("get_status_display", "وضعیت"), ("get_payment_status_display", "پرداخت"), ("total", "مبلغ (ریال)")]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset
        qs = Order.objects.filter(customer=self.customer)
        return qs.annotate(**LIST_COUNTS) if self.action in ("list", "export") else qs.prefetch_related(*DETAIL_PREFETCH)

    def get_serializer_class(self):
        return OrderListSerializer if self.action == "list" else PortalOrderSerializer

    def _detail(self, pk, status=200):
        return Response(PortalOrderSerializer(self.get_queryset().get(pk=pk)).data, status=status)

    @extend_schema(request=OrderCreateSerializer, responses=PortalOrderSerializer)
    def create(self, request):
        """Without items the cart is ordered and then emptied."""
        data = OrderCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        items, from_cart = v.get("items"), not v.get("items")
        key = idempotency_key(request)
        if from_cart:
            previous = Order.objects.filter(customer=self.customer, idempotency_key=key).first() if key else None
            if previous:
                return self._detail(previous.pk, 201)
            cart = Cart.objects.filter(customer=self.customer).first()
            items = [{"product": i.product_id, "quantity": i.quantity} for i in cart.items.all()] if cart else []
        order = services.place_order(self.customer, items, user=request.user, payment_method=v["payment_method"], note=v.get("note", ""),
                                     address=v.get("address", ""), source=v["source"], idempotency_key=key, submit=not v["draft"], clear_cart=from_cart)
        return self._detail(order.pk, 201)

    @extend_schema(request=None, responses=PortalOrderSerializer)
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        services.submit_draft(self.get_object().pk, user=request.user)
        return self._detail(pk)

    @extend_schema(request=ReasonSerializer, responses=PortalOrderSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        data = ReasonSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.cancel_order(self.get_object().pk, user=request.user, reason=data.validated_data.get("note") or "لغو توسط مشتری", by_customer=True)
        return self._detail(pk)

    @extend_schema(request=None, responses=PortalOrderSerializer)
    @action(detail=True, methods=["post"], url_path="use-credit")
    def use_credit(self, request, pk=None):
        services.switch_to_credit(self.get_object().pk, user=request.user)
        return self._detail(pk)

    @extend_schema(request=ChangeCreateSerializer, responses=PortalOrderSerializer)
    @action(detail=True, methods=["post"], url_path="change-requests")
    def change_request(self, request, pk=None):
        data = ChangeCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.request_change(self.get_object().pk, user=request.user, **data.validated_data)
        return self._detail(pk, 201)


def _quote_payload(customer, pairs):
    """pairs: [(product with stock, quantity)]. Problems are reported per line instead of failing the whole request."""
    products = [p for p, _ in pairs]
    prices, lines, valid = catalog_prices(customer, products), [], []
    for product, quantity in pairs:
        problem = None
        if product.status != "active":
            problem = "این کالا دیگر عرضه نمی‌شود."
        elif prices[product.pk] is None:
            problem = "قیمت این کالا تعیین نشده است."
        elif quantity < product.min_order_quantity:
            problem = f"حداقل سفارش {product.min_order_quantity} {product.unit} است."
        elif quantity > product.available_quantity:
            problem = f"موجودی قابل فروش {product.available_quantity} {product.unit} است."
        if problem is None or prices[product.pk] is not None:
            valid.append((product, quantity))
        lines.append({"product": product.pk, "name": product.name, "sku": product.sku, "unit": product.unit, "brand_name": product.brand.name,
                      "category": product.category_id, "image": product.images.all()[0].file.url if product.images.all() else None, "quantity": quantity,
                      "min_order_quantity": product.min_order_quantity, "available_quantity": product.available_quantity, "problem": problem})
    q = quote(customer, valid)
    by_id = {line.product.pk: line for line in q.lines}
    for line in lines:
        x = by_id.get(line["product"])
        line |= {"list_price": str(x.list_price), "unit_price": str(x.unit_price), "line_total": str(x.total), "campaign": x.campaign.title if x.campaign else None} if x else {
            "list_price": None, "unit_price": None, "line_total": None, "campaign": None}
    return {"lines": lines, "subtotal": str(q.subtotal), "discount": str(q.discount), "tax_rate": str(q.tax_rate), "tax": str(q.tax),
            "shipping": str(q.shipping if lines else 0), "total": str(q.total if lines else 0),
            "can_order": bool(lines) and all(line["problem"] is None for line in lines)}


class CartView(PortalMixin, APIView):
    def _payload(self):
        cart = Cart.objects.filter(customer=self.customer).first()
        quantities = {i.product_id: i.quantity for i in cart.items.all()} if cart else {}
        products = {p.pk: p for p in with_stock(product_queryset().filter(pk__in=quantities))}
        return Response(_quote_payload(self.customer, [(products[pk], q) for pk, q in quantities.items()]))

    @extend_schema(responses=dict)
    def get(self, request):
        return self._payload()

    @extend_schema(request=LineSerializer, responses=dict)
    def put(self, request):
        """Sets the quantity of one product; zero removes it."""
        try:
            product, quantity = int(request.data.get("product")), int(request.data.get("quantity"))
        except (TypeError, ValueError):
            raise serializers.ValidationError("کالا یا تعداد معتبر نیست.") from None
        services.set_cart_item(self.customer, product, quantity)
        return self._payload()

    @extend_schema(responses=dict)
    def delete(self, request):
        Cart.objects.filter(customer=self.customer).delete()
        return self._payload()


class QuickLineSerializer(serializers.Serializer):
    product = serializers.IntegerField(required=False)
    code = serializers.CharField(max_length=60, required=False)
    quantity = serializers.IntegerField(min_value=1, max_value=1_000_000)


class QuoteSerializer(serializers.Serializer):
    items = QuickLineSerializer(many=True, allow_empty=True, max_length=300)


class QuoteView(PortalMixin, APIView):
    """Quick order: resolves product codes or barcodes and returns prices calculated by the backend."""

    @extend_schema(request=QuoteSerializer, responses=dict)
    def post(self, request):
        data = QuoteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        merged, unknown = {}, []
        for item in data.validated_data["items"]:
            pk = item.get("product")
            if pk is None:
                code = ascii_digits(item.get("code", "")).strip()
                found = Product.objects.filter(status="active").filter(Q(sku__iexact=code) | Q(barcodes__code=code)).first() if code else None
                if found is None:
                    unknown.append(code)
                    continue
                pk = found.pk
            merged[pk] = merged.get(pk, 0) + item["quantity"]
        products = {p.pk: p for p in with_stock(product_queryset().filter(pk__in=merged, status="active"))}
        payload = _quote_payload(self.customer, [(products[pk], q) for pk, q in merged.items() if pk in products])
        return Response(payload | {"unknown_codes": unknown})


# ------------------------------------------------------------------ staff
class ApproveSerializer(ReasonSerializer):
    shipping_cost = serializers.DecimalField(20, 0, min_value=0, required=False, allow_null=True)


class AdvanceSerializer(ReasonSerializer):
    status = serializers.ChoiceField(["preparing", "ready", "shipped", "delivered"])
    carrier = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tracking_code = serializers.CharField(max_length=80, required=False, allow_blank=True)
    receiver_name = serializers.CharField(max_length=120, required=False, allow_blank=True)


class ReviewSerializer(serializers.Serializer):
    approve = serializers.BooleanField()
    response = serializers.CharField(max_length=500, required=False, allow_blank=True)


class OrderViewSet(ReadViewSet):
    permission_map = {"list": "orders.view", "counts": "orders.view", "create": "orders.create", "submit": "orders.create", "approve": "orders.approve",
                      "reject": "orders.reject", "advance": "orders.fulfill", "cancel": "orders.cancel", "notes": "orders.notes",
                      "use_credit": "credits.manage"}
    http_method_names = ["get", "post"]
    search_fields = ["number", "customer__business_name", "customer__code", "customer__user__mobile", "customer__user__full_name"]
    filterset_fields = {"status": ["exact", "in"], "payment_status": ["exact", "in"], "payment_method": ["exact"], "customer": ["exact"],
                        "customer_type": ["exact"], "sales_employee": ["exact"], "parsian_sync_status": ["exact"], "created_at": ["date__gte", "date__lte"]}
    ordering_fields = ["created_at", "total", "number"]
    export_name = "orders"
    export_columns = [("number", "شماره"), ("submitted_at", "تاریخ"), ("customer.business_name", "مشتری"), ("get_customer_type_display", "نوع مشتری"),
                      ("get_status_display", "وضعیت"), ("get_payment_status_display", "پرداخت"), ("total", "مبلغ (ریال)"), ("paid_amount", "پرداخت‌شده (ریال)")]

    def get_queryset(self):
        qs = Order.objects.select_related("customer__user", "customer__province", "sales_employee", "finance_employee")
        if self.action in ("list", "export"):
            qs = qs.annotate(**LIST_COUNTS, pending_changes=Count("change_requests", filter=Q(change_requests__status="pending"), distinct=True))
            return qs.filter(pending_changes__gt=0) if self.request.query_params.get("has_changes") == "true" else qs
        return qs.prefetch_related(*DETAIL_PREFETCH)

    def get_serializer_class(self):
        return StaffOrderListSerializer if self.action == "list" else StaffOrderSerializer

    def _detail(self, pk, status=200):
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data, status=status)

    @staticmethod
    def _valid(serializer_class, request):
        data = serializer_class(data=request.data)
        data.is_valid(raise_exception=True)
        return data.validated_data

    @extend_schema(responses=dict)
    @action(detail=False, methods=["get"])
    def counts(self, request):
        rows = dict(Order.objects.order_by().values("status").annotate(n=Count("id")).values_list("status", "n"))
        return Response({"by_status": {s: rows.get(s, 0) for s in Order.Status.values},
                         "pending_changes": OrderChangeRequest.objects.filter(status="pending").count()})

    @extend_schema(request=StaffOrderCreateSerializer, responses=StaffOrderSerializer)
    def create(self, request):
        v = self._valid(StaffOrderCreateSerializer, request)
        order = services.place_order(v["customer"], v.get("items") or [], user=request.user, payment_method=v["payment_method"], note=v.get("note", ""),
                                     address=v.get("address", ""), source="staff", idempotency_key=idempotency_key(request), submit=not v["draft"])
        return self._detail(order.pk, 201)

    @extend_schema(request=None, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        services.submit_draft(self.get_object().pk, user=request.user)
        return self._detail(pk)

    @extend_schema(request=ApproveSerializer, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        v = self._valid(ApproveSerializer, request)
        services.approve_order(self.get_object().pk, user=request.user, shipping_cost=v.get("shipping_cost"), note=v.get("note", ""))
        return self._detail(pk)

    @extend_schema(request=ReasonSerializer, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        services.reject_order(self.get_object().pk, user=request.user, reason=self._valid(ReasonSerializer, request).get("note", ""))
        return self._detail(pk)

    @extend_schema(request=AdvanceSerializer, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"])
    def advance(self, request, pk=None):
        v = self._valid(AdvanceSerializer, request)
        services.advance(self.get_object().pk, v.pop("status"), user=request.user, **v)
        return self._detail(pk)

    @extend_schema(request=ReasonSerializer, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        services.cancel_order(self.get_object().pk, user=request.user, reason=self._valid(ReasonSerializer, request).get("note", ""))
        return self._detail(pk)

    @extend_schema(request=None, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"], url_path="use-credit")
    def use_credit(self, request, pk=None):
        services.switch_to_credit(self.get_object().pk, user=request.user)
        return self._detail(pk)

    @extend_schema(request=NoteSerializer, responses=StaffOrderSerializer)
    @action(detail=True, methods=["post"])
    def notes(self, request, pk=None):
        services.add_note(self.get_object(), user=request.user, text=self._valid(NoteSerializer, request)["text"])
        return self._detail(pk, 201)


class ChangeRequestViewSet(ReadViewSet):
    queryset = OrderChangeRequest.objects.select_related("order__customer")
    serializer_class = ChangeRequestSerializer
    permission_map = {"list": "orders.view", "review": "orders.changes"}
    filterset_fields = ["status", "kind", "order"]
    search_fields = ["order__number", "order__customer__business_name"]

    @extend_schema(request=ReviewSerializer, responses=ChangeRequestSerializer)
    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        data = ReviewSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        change = services.review_change(self.get_object().pk, user=request.user, **data.validated_data)
        return Response(self.get_serializer(change).data)


class StaffQuoteView(APIView):
    """Price preview while sales enters an order for a customer."""

    permission_code = "orders.create"

    @extend_schema(request=StaffOrderCreateSerializer, responses=dict)
    def post(self, request):
        data = StaffOrderCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        customer = data.validated_data["customer"]
        if not customer.is_approved:
            raise BusinessError("حساب مشتری هنوز تأیید نشده است.")
        merged = {}
        for item in data.validated_data.get("items") or []:
            merged[item["product"]] = merged.get(item["product"], 0) + item["quantity"]
        products = {p.pk: p for p in with_stock(product_queryset().filter(pk__in=merged))}
        return Response(_quote_payload(customer, [(products[pk], q) for pk, q in merged.items() if pk in products]))
