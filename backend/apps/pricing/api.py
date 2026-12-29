from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.viewsets import AuditedModelViewSet
from apps.products.models import Product

from .models import CustomerPrice, PriceHistory, PriceTier
from .services import set_prices


class PriceSetSerializer(serializers.Serializer):
    base = serializers.DecimalField(20, 0, min_value=0, allow_null=True, required=False)
    retailer = serializers.DecimalField(20, 0, min_value=0, allow_null=True, required=False)
    technician = serializers.DecimalField(20, 0, min_value=0, allow_null=True, required=False)
    reason = serializers.CharField(max_length=200, required=False, allow_blank=True)


class PriceHistorySerializer(serializers.ModelSerializer):
    tier_display = serializers.CharField(source="get_tier_display")
    user_name = serializers.CharField(source="user.full_name", default=None)

    class Meta:
        model = PriceHistory
        fields = ["id", "tier", "tier_display", "old_amount", "new_amount", "reason", "user_name", "created_at"]


class ProductPriceView(APIView):
    permission_map = {"get": "prices.view", "put": "prices.update"}

    def _payload(self, product):
        prices = dict(product.prices.values_list("tier", "amount"))
        return Response({"prices": {t: str(prices[t]) if t in prices else None for t in PriceTier.values},
                         "history": PriceHistorySerializer(product.price_history.select_related("user")[:50], many=True).data})

    @extend_schema(responses=dict)
    def get(self, request, pk):
        return self._payload(get_object_or_404(Product, pk=pk))

    @extend_schema(request=PriceSetSerializer, responses=dict)
    def put(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        data = PriceSetSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = dict(data.validated_data)
        reason = values.pop("reason", "")
        set_prices(product, values, user=request.user, reason=reason)
        return self._payload(product)


class CustomerPriceSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    customer_name = serializers.CharField(source="customer.business_name", read_only=True)

    class Meta:
        model = CustomerPrice
        fields = ["id", "product", "product_name", "product_sku", "customer", "customer_name", "amount", "valid_until", "created_at"]
        extra_kwargs = {"amount": {"min_value": 1}}


class CustomerPriceViewSet(AuditedModelViewSet):
    queryset = CustomerPrice.objects.select_related("product", "customer")
    serializer_class = CustomerPriceSerializer
    permission_map = {"list": "prices.view", "*": "prices.update"}
    search_fields = ["product__search_text", "customer__business_name"]
    filterset_fields = ["product", "customer"]
    export_name = "customer-prices"
    export_columns = [("product.sku", "کد"), ("product.name", "محصول"), ("customer.business_name", "مشتری"), ("amount", "قیمت (ریال)")]
