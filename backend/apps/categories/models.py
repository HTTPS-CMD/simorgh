from django.db import models

from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment


class Category(TimeStampedModel):
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="children")
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=110, unique=True, allow_unicode=True)
    description = models.TextField(blank=True)
    image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order", "name"]
        constraints = [models.UniqueConstraint(fields=["parent", "name"], nulls_distinct=False, name="uniq_category_name")]

    def __str__(self):
        return self.name
