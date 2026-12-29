import secrets
from urllib.parse import urlsplit

import requests
from django.conf import settings
from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions, serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit_logs.services import audit
from apps.common.exceptions import BusinessError
from apps.common.pagination import StandardPagination
from apps.common.text import normalize
from apps.common.viewsets import AuditedModelViewSet
from apps.system_settings.api import FileUrlField
from apps.system_settings.services import update_settings

from . import services
from .models import MissingPage, Redirect, SeoMeta


class SeoMetaSerializer(serializers.ModelSerializer):
    og_image = FileUrlField(required=False, allow_null=True)

    class Meta:
        model = SeoMeta
        fields = ["title", "description", "keyword", "canonical", "noindex", "nofollow", "in_sitemap", "cornerstone", "og_title", "og_description", "og_image"]

    def validate_canonical(self, value):
        value = value.strip()
        if value and not (value.startswith("https://") or (value.startswith("/") and not value.startswith("//"))):
            raise serializers.ValidationError("نشانی باید با / یا https:// شروع شود.")
        return value


class SeoSaveSerializer(SeoMetaSerializer):
    slug = serializers.CharField(required=False, allow_blank=False, max_length=100)

    class Meta(SeoMetaSerializer.Meta):
        fields = [*SeoMetaSerializer.Meta.fields, "slug"]


def _target(kind, key):
    if item := services.find(kind, key):
        return item
    raise exceptions.NotFound()


def _detail(item, meta=None):
    values = services.site()
    meta = meta or SeoMeta.objects.filter(kind=item.kind, key=item.key).select_related("og_image").first()
    return {"kind": item.kind, "key": item.key, "name": item.name, "path": item.path, "slug": item.slug,
            "meta": SeoMetaSerializer(meta or SeoMeta(kind=item.kind, key=item.key)).data,
            "preview": services.resolve(item, meta, values), **services.analyze(item, meta, values, services.repeated_keywords())}


TARGET = [OpenApiParameter("kind", str, required=True), OpenApiParameter("key", str, required=True)]


class SeoOverviewView(APIView):
    permission_code = "seo.manage"

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(services.overview())


class SeoItemsView(APIView):
    """Every public page of one kind with what search engines see and its score."""

    permission_code = "seo.manage"

    @extend_schema(parameters=[OpenApiParameter(n, str) for n in ("kind", "search", "state", "page", "page_size")], responses=dict)
    def get(self, request):
        kind, term, state = (request.query_params.get(k, "") for k in ("kind", "search", "state"))
        kind = kind or "page"
        if kind not in services.KINDS:
            raise exceptions.NotFound()
        written = services.metas(kind)
        chosen = {"no_keyword": lambda m: m.keyword, "noindex": lambda m: m.noindex, "cornerstone": lambda m: m.cornerstone}.get(state)
        keys = {key for (_, key), m in written.items() if chosen and chosen(m)}
        if kind == "page":
            rows = [p for p, (name, *_) in services.PAGES.items() if normalize(term) in normalize(f"{name} {p}")]
            if chosen:
                rows = [p for p in rows if (p in keys) != (state == "no_keyword")]
        else:
            rows = services.queryset(kind)
            for word in normalize(term).split():
                rows = rows.filter(search_text__contains=word) if kind == "product" else rows.filter(Q(name__icontains=word) | Q(slug__icontains=word))
            if chosen:
                rows = rows.exclude(pk__in=keys) if state == "no_keyword" else rows.filter(pk__in=keys)
        pages = StandardPagination()
        values, repeated = services.site(), services.repeated_keywords()
        result = []
        for obj in pages.paginate_queryset(rows, request, view=self):
            item = services.item_of(kind, obj)
            meta = written.get((kind, item.key))
            seen = services.resolve(item, meta, values)
            result.append({"id": item.key, "kind": kind, "key": item.key, "name": item.name, "path": item.path, "title": seen["title"], "description": seen["description"],
                           "own_title": meta.title if meta else "", "own_description": meta.description if meta else "",
                           "keyword": meta.keyword if meta else "", "index": seen["index"], "cornerstone": bool(meta and meta.cornerstone),
                           "score": services.analyze(item, meta, values, repeated)["score"]})
        return pages.get_paginated_response(result)


class SeoItemView(APIView):
    permission_code = "seo.manage"

    @extend_schema(parameters=TARGET, responses=dict)
    def get(self, request):
        return Response(_detail(_target(request.query_params.get("kind"), request.query_params.get("key"))))

    @extend_schema(parameters=TARGET, request=SeoSaveSerializer, responses=dict)
    def put(self, request):
        item = _target(request.query_params.get("kind"), request.query_params.get("key"))
        data = SeoSaveSerializer(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        return Response(_detail(services.save_meta(item, dict(data.validated_data))))

    @extend_schema(parameters=TARGET, request=SeoSaveSerializer, responses=dict)
    def post(self, request):
        """Score and preview of what is being typed. Nothing is saved."""
        item = _target(request.query_params.get("kind"), request.query_params.get("key"))
        data = SeoSaveSerializer(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        draft = {k: v for k, v in data.validated_data.items() if k != "slug"}
        stored = SeoMeta.objects.filter(kind=item.kind, key=item.key).first() or SeoMeta(kind=item.kind, key=item.key)
        for name, value in draft.items():
            setattr(stored, name, value)
        return Response(_detail(item, stored))


class IndexNowView(APIView):
    """Tells Bing, Yandex and the other IndexNow engines about every page in the sitemap."""

    permission_code = "seo.manage"

    @extend_schema(request=None, responses=dict)
    def post(self, request):
        base = settings.PUBLIC_BASE_URL.rstrip("/")
        host = urlsplit(base).hostname or ""
        if not base.startswith("https://") or "." not in host:
            raise BusinessError("ارسال فقط روی دامنهٔ اصلی سایت با HTTPS ممکن است.")
        key = services.site()["seo.indexnow_key"]
        if not key:
            key = secrets.token_hex(16)
            update_settings({"seo.indexnow_key": key})
            raise BusinessError("کلید IndexNow ساخته شد. کش سایت را پاک کنید و دوباره بزنید تا نشانی‌ها ارسال شوند.")
        urls = [base + row["path"] for row in services.sitemap()][:10000]
        if not urls:
            raise BusinessError("نقشهٔ سایت خالی یا خاموش است.")
        try:
            answer = requests.post("https://api.indexnow.org/indexnow", timeout=15,
                                   json={"host": host, "key": key, "keyLocation": f"{base}/indexnow.txt", "urlList": urls})
        except requests.RequestException:
            raise BusinessError("ارتباط با IndexNow برقرار نشد.") from None
        if answer.status_code not in (200, 202):
            raise BusinessError(f"IndexNow درخواست را نپذیرفت (کد {answer.status_code}).")
        audit("seo.indexnow", summary=f"{len(urls)} نشانی")
        return Response({"count": len(urls)})


class RedirectSerializer(serializers.ModelSerializer):
    match_display = serializers.CharField(source="get_match_display", read_only=True)

    class Meta:
        model = Redirect
        fields = ["id", "source", "target", "match", "match_display", "code", "is_active", "hits", "last_hit_at"]
        read_only_fields = ["hits", "last_hit_at"]
        extra_kwargs = {"source": {"validators": []}}

    def validate(self, data):
        source, target, code = (data.get(k, getattr(self.instance, k, d)) for k, d in (("source", ""), ("target", ""), ("code", 301)))
        source = services.clean_path(source)
        if not source.startswith("/") or source.startswith(("//", "/api/", "/admin", "/portal", "/_next", "/cache")) or source == "/":
            raise serializers.ValidationError({"source": "مسیر داخلی سایت را بنویسید، مثل ‎/old-page. صفحهٔ اصلی و پنل‌ها قابل انتقال نیستند."})
        if Redirect.objects.filter(source=source).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"source": "برای این نشانی قبلاً مقصد ثبت شده است."})
        target = target.strip()
        if code != Redirect.Code.GONE:
            if not (target.startswith("https://") or (target.startswith("/") and not target.startswith("//"))):
                raise serializers.ValidationError({"target": "مقصد باید با / یا https:// شروع شود."})
            if services.clean_path(target) == source or (data.get("match") == "prefix" and target.startswith(source + "/")):
                raise serializers.ValidationError({"target": "مقصد همان نشانی مبدأ است."})
        return data | {"source": source, "target": "" if code == Redirect.Code.GONE else target}

    def save(self, **kwargs):
        MissingPage.objects.filter(path=self.validated_data["source"]).delete()  # it is dealt with
        return super().save(**kwargs)


class RedirectViewSet(AuditedModelViewSet):
    queryset = Redirect.objects.all()
    serializer_class = RedirectSerializer
    permission_code = "seo.manage"
    search_fields = ["source", "target"]
    filterset_fields = ["is_active", "code"]
    ordering_fields = ["hits", "last_hit_at", "source"]
    export_name = "redirects"
    export_columns = [("source", "مبدأ"), ("target", "مقصد"), ("code", "کد"), ("hits", "بازدید")]


class MissingPageSerializer(serializers.ModelSerializer):
    class Meta:
        model = MissingPage
        fields = ["id", "path", "referrer", "hits", "first_seen", "last_seen"]


class MissingPageViewSet(AuditedModelViewSet):
    queryset = MissingPage.objects.all()
    serializer_class = MissingPageSerializer
    permission_code = "seo.manage"
    http_method_names = ["get", "delete", "head", "options"]
    search_fields = ["path"]
    ordering_fields = ["hits", "last_seen"]
    export_name = "missing-pages"
    export_columns = [("path", "نشانی"), ("hits", "بازدید"), ("referrer", "از صفحهٔ"), ("last_seen", "آخرین بار")]


# ------------------------------------------------------------------ public site
class PublicSeoView(APIView):
    """Site-wide values for the head of every page, robots.txt and llms.txt."""

    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        v = services.site()
        image = v["seo.og_image"]
        return Response({
            "site_name": v["company.name"], "blocked": v["seo.block_all"], "sitemap": v["seo.sitemap"] and not v["seo.block_all"], "llms": v["seo.llms"],
            "og_image": f"/api/files/{image}/" if image else None, "twitter_card": v["seo.twitter_card"], "twitter_site": v["seo.twitter_site"],
            "profiles": v["seo.profiles"].splitlines(), "schema": v["seo.schema"], "org_type": v["seo.org_type"], "breadcrumbs": v["seo.breadcrumbs"],
            "search_box": v["seo.search_box"], "robots_extra": v["seo.robots_extra"], "ga4": v["seo.ga4"], "indexnow_key": v["seo.indexnow_key"],
            "verify": {k: v[f"seo.verify_{k}"] for k in ("google", "bing", "yandex", "pinterest")},
        })


class PublicSeoMetaView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(parameters=TARGET, responses=dict)
    def get(self, request):
        item = _target(request.query_params.get("kind"), request.query_params.get("key"))
        meta = SeoMeta.objects.filter(kind=item.kind, key=item.key).select_related("og_image").first()
        return Response(services.resolve(item, meta, services.site()))


class PublicSitemapView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(services.sitemap())


class VisitSerializer(serializers.Serializer):
    path = serializers.RegexField(r"^/", max_length=1000)
    referrer = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class PublicRedirectsView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(list(Redirect.objects.filter(is_active=True).values("source", "target", "match", "code")))

    @extend_schema(request=VisitSerializer, responses={204: None})
    def post(self, request):
        """The web server reports a used redirect or an address it could not find."""
        data = VisitSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.record_visit(data.validated_data["path"], data.validated_data.get("referrer", ""))
        return Response(status=204)
