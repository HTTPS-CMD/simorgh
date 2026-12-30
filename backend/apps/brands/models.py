from django.db import models

from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment


class Brand(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=110, unique=True, allow_unicode=True)
    country = models.CharField(max_length=60, blank=True)
    description = models.TextField(blank=True)
    logo = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    # Every brand is one price list; the chosen ones get their own link in the menus.
    in_price_menu = models.BooleanField(default=False)
    price_list_at = models.DateTimeField(null=True, blank=True)
    import_label = models.CharField("نام در فایل اکسل", max_length=100, blank=True)

    class Meta:
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name
