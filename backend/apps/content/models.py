from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment


class ScheduledQuerySet(models.QuerySet):
    def live(self):
        now = timezone.now()
        return self.filter(is_active=True).filter(Q(starts_at=None) | Q(starts_at__lte=now)).filter(Q(ends_at=None) | Q(ends_at__gt=now))


class Scheduled(TimeStampedModel):
    link = models.CharField("نشانی مقصد", max_length=300, blank=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    objects = ScheduledQuerySet.as_manager()

    class Meta:
        abstract = True


class Banner(Scheduled):
    """A slide of the home page or one of the promotion cards below it."""

    class Position(models.TextChoices):
        HERO = "hero", "اسلایدر بالای صفحه"
        PROMO = "promo", "کارت‌های تبلیغاتی"

    class Theme(models.TextChoices):
        BLUE = "blue", "آبی"
        ORANGE = "orange", "نارنجی"
        LIGHT = "light", "روشن"

    class Art(models.TextChoices):
        NONE = "none", "بدون طرح"
        DISC = "disc", "دیسک و کالیپر ترمز"
        SHOCK = "shock", "کمک‌فنر"
        PLUG = "plug", "شمع"
        GEARS = "gears", "چرخ‌دنده"

    position = models.CharField(max_length=10, choices=Position.choices, default=Position.HERO)
    title = models.CharField(max_length=120)
    highlight = models.CharField("بخش رنگی عنوان", max_length=80, blank=True)
    subtitle = models.CharField(max_length=300, blank=True)
    button_label = models.CharField(max_length=40, blank=True)
    image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    mobile_image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    image_only = models.BooleanField("تصویر آماده است و متن روی آن نوشته نشود", default=False)
    theme = models.CharField(max_length=10, choices=Theme.choices, default=Theme.BLUE)
    art = models.CharField(max_length=10, choices=Art.choices, default=Art.NONE)

    class Meta:
        ordering = ["position", "sort_order", "id"]
        constraints = [models.CheckConstraint(condition=Q(ends_at=None) | Q(starts_at=None) | Q(ends_at__gt=F("starts_at")), name="banner_dates_ordered")]

    def __str__(self):
        return self.title


class Notice(Scheduled):
    """One line of the moving announcement bar."""

    text = models.CharField(max_length=200)

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [models.CheckConstraint(condition=Q(ends_at=None) | Q(starts_at=None) | Q(ends_at__gt=F("starts_at")), name="notice_dates_ordered")]

    def __str__(self):
        return self.text
