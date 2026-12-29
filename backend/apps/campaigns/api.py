from django.db import transaction
from rest_framework import serializers

from apps.common.viewsets import AuditedModelViewSet
from apps.products.models import Product
from apps.system_settings.api import FileUrlField

from .models import Campaign, DiscountRule


class DiscountRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiscountRule
        fields = ["kind", "value", "min_quantity"]
        validators = []

    def validate(self, data):
        if data["value"] <= 0 or (data["kind"] == "percent" and data["value"] > 100):
            raise serializers.ValidationError({"value": "مقدار تخفیف معتبر نیست."})
        return data


class CampaignSerializer(serializers.ModelSerializer):
    image = FileUrlField(required=False, allow_null=True)
    rules = DiscountRuleSerializer(many=True)
    # Declared here because DRF makes a many-to-many with a through model read-only.
    products = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), many=True, required=False)
    audience_display = serializers.CharField(source="get_audience_display", read_only=True)
    scope_display = serializers.CharField(source="get_scope_display", read_only=True)
    selected = serializers.SerializerMethodField()

    class Meta:
        model = Campaign
        fields = ["id", "title", "description", "image", "starts_at", "ends_at", "audience", "audience_display", "scope",
                  "scope_display", "min_order_amount", "is_active", "products", "brands", "categories", "customers", "rules", "selected"]
        extra_kwargs = {k: {"required": False} for k in ("products", "brands", "categories", "customers")}

    def get_selected(self, obj) -> dict:
        return {k: [{"id": o.pk, "label": getattr(o, "name", None) or getattr(o, "business_name", "")} for o in getattr(obj, k).all()]
                for k in ("products", "brands", "categories", "customers")}

    def validate_rules(self, rules):
        if not rules:
            raise serializers.ValidationError("حداقل یک قانون تخفیف لازم است.")
        if len({r["min_quantity"] for r in rules}) != len(rules):
            raise serializers.ValidationError("حداقل تعداد در قوانین تخفیف نباید تکراری باشد.")
        return rules

    def validate(self, data):
        def value(key):
            return data.get(key, getattr(self.instance, key, None))

        if value("ends_at") and value("starts_at") and value("ends_at") <= value("starts_at"):
            raise serializers.ValidationError({"ends_at": "پایان باید بعد از شروع باشد."})
        scope, audience = value("scope"), value("audience")
        if scope and scope != "all" and not (data[scope] if scope in data else self.instance and getattr(self.instance, scope).exists()):
            raise serializers.ValidationError({scope: "حداقل یک مورد انتخاب کنید."})
        if audience == "customers" and not (data["customers"] if "customers" in data else self.instance and self.instance.customers.exists()):
            raise serializers.ValidationError({"customers": "حداقل یک مشتری انتخاب کنید."})
        return data

    @transaction.atomic
    def create(self, data):
        return self._save(Campaign(), data)

    @transaction.atomic
    def update(self, instance, data):
        return self._save(instance, data)

    def _save(self, campaign, data):
        rules = data.pop("rules", None)
        relations = {k: data.pop(k) for k in ("products", "brands", "categories", "customers") if k in data}
        for key, value in data.items():
            setattr(campaign, key, value)
        campaign.save()
        for key, value in relations.items():
            getattr(campaign, key).set(value)
        if rules is not None:
            campaign.rules.all().delete()
            DiscountRule.objects.bulk_create([DiscountRule(campaign=campaign, **r) for r in rules])
        campaign._prefetched_objects_cache = {}
        return campaign


class CampaignViewSet(AuditedModelViewSet):
    queryset = Campaign.objects.select_related("image").prefetch_related("rules", "products", "brands", "categories", "customers")
    serializer_class = CampaignSerializer
    permission_map = {"list": "campaigns.view", "*": "campaigns.manage"}
    search_fields = ["title"]
    filterset_fields = ["audience", "scope", "is_active"]
    ordering_fields = ["starts_at", "ends_at", "title"]
    export_name = "campaigns"
    export_columns = [("title", "عنوان"), ("get_audience_display", "گروه"), ("get_scope_display", "محصولات"), ("starts_at", "شروع"),
                      ("ends_at", "پایان"), ("is_active", "فعال")]
