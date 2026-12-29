from django.db import models

from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment


class SeoMeta(TimeStampedModel):
    """What an administrator wrote for one page. Anything left empty comes from the templates in the settings."""

    class Kind(models.TextChoices):
        PAGE = "page", "صفحه"
        PRODUCT = "product", "قطعه"
        CATEGORY = "category", "دسته"
        BRAND = "brand", "برند"
        MAKER = "manufacturer", "خودروساز"
        VEHICLE = "vehicle", "خودرو"

    kind = models.CharField(max_length=20, choices=Kind.choices)
    key = models.CharField("مسیر صفحه یا شناسهٔ رکورد", max_length=100)
    title = models.CharField(max_length=200, blank=True)
    description = models.CharField(max_length=400, blank=True)
    keyword = models.CharField("کلیدواژهٔ اصلی", max_length=100, blank=True)
    canonical = models.CharField(max_length=400, blank=True)
    noindex = models.BooleanField(default=False)
    nofollow = models.BooleanField(default=False)
    in_sitemap = models.BooleanField(default=True)
    cornerstone = models.BooleanField("محتوای کلیدی", default=False)
    og_title = models.CharField(max_length=200, blank=True)
    og_description = models.CharField(max_length=400, blank=True)
    og_image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["kind", "key"], name="seo_meta_unique_target")]

    def __str__(self):
        return f"{self.kind}:{self.key}"


class Redirect(TimeStampedModel):
    class Match(models.TextChoices):
        EXACT = "exact", "همین نشانی"
        PREFIX = "prefix", "این نشانی و زیرشاخه‌هایش"

    class Code(models.IntegerChoices):
        MOVED = 301, "۳۰۱، انتقال دائمی"
        FOUND = 302, "۳۰۲، انتقال موقت"
        TEMPORARY = 307, "۳۰۷، موقت با حفظ روش"
        GONE = 410, "۴۱۰، محتوا حذف شده"

    source = models.CharField(max_length=400, unique=True)
    target = models.CharField(max_length=400, blank=True)
    match = models.CharField(max_length=10, choices=Match.choices, default=Match.EXACT)
    code = models.PositiveSmallIntegerField(choices=Code.choices, default=Code.MOVED)
    is_active = models.BooleanField(default=True)
    hits = models.PositiveIntegerField(default=0)
    last_hit_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.source


class MissingPage(models.Model):
    """Addresses that visitors asked for and the site did not have."""

    path = models.CharField(max_length=400, unique=True)
    referrer = models.CharField(max_length=400, blank=True)
    hits = models.PositiveIntegerField(default=1)
    first_seen = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-last_seen"]

    def __str__(self):
        return self.path
