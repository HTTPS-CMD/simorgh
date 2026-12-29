from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField("زمان ایجاد", auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField("آخرین تغییر", auto_now=True)

    class Meta:
        abstract = True


def money_field(verbose="", **kwargs):
    """All amounts are stored in Rial without fractions."""
    kwargs.setdefault("max_digits", 20)
    kwargs.setdefault("decimal_places", 0)
    return models.DecimalField(verbose, **kwargs)


class DocumentSequence(models.Model):
    """Gap-free counters. The row is locked in the same transaction that uses the number."""

    key = models.CharField(max_length=40)
    year = models.PositiveIntegerField()
    last_value = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["key", "year"], name="uniq_sequence_key_year")]

    def __str__(self):
        return f"{self.key}-{self.year}: {self.last_value}"
