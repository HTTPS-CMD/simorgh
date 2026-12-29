from django.db import transaction

from .jalali import jalali_year
from .models import DocumentSequence


@transaction.atomic
def next_number(prefix: str) -> str:
    year = jalali_year()
    DocumentSequence.objects.get_or_create(key=prefix, year=year)
    seq = DocumentSequence.objects.select_for_update().get(key=prefix, year=year)
    seq.last_value += 1
    seq.save(update_fields=["last_value"])
    return f"{prefix}-{year}-{seq.last_value:06d}"
