from django.db import models
from django.db.models import F, Q

from apps.common.models import TimeStampedModel
from apps.system_settings.models import FileAttachment


class VehicleManufacturer(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=110, unique=True, allow_unicode=True)
    logo = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name


class VehicleModel(TimeStampedModel):
    manufacturer = models.ForeignKey(VehicleManufacturer, on_delete=models.PROTECT, related_name="models")
    brand = models.CharField("نشان تجاری", max_length=100, blank=True)
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=130, unique=True, allow_unicode=True)
    image = models.ForeignKey(FileAttachment, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    year_from = models.PositiveSmallIntegerField(null=True, blank=True)
    year_to = models.PositiveSmallIntegerField(null=True, blank=True)
    description = models.TextField(blank=True)
    # Words in a product name that mean "fits this vehicle", used while importing price lists.
    keywords = models.CharField("کلمه‌های تشخیص در نام کالا", max_length=200, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["manufacturer__sort_order", "sort_order", "name"]
        constraints = [
            models.UniqueConstraint(fields=["manufacturer", "name"], name="uniq_vehicle_name"),
            models.CheckConstraint(
                condition=Q(year_from=None) | Q(year_to=None) | Q(year_to__gte=F("year_from")), name="vehicle_years_ordered"),
        ]

    def __str__(self):
        return f"{self.manufacturer.name} {self.name}"
