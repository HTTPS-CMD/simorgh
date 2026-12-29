from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedModel


class Department(models.Model):
    code = models.SlugField(max_length=30, unique=True)
    name = models.CharField(max_length=80, unique=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


class Employee(TimeStampedModel):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="employee")
    department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.PROTECT, related_name="employees")
    personnel_code = models.CharField(max_length=30, unique=True, null=True, blank=True)
    job_title = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.user.full_name
