from functools import partial

from django.db import migrations, models


# The two customer groups are now "credit" and "cash". Prices, orders and access stay with the customers who had them.
NEW = {"retailer": "credit", "technician": "cash"}


def rename(apps, schema_editor, names, reverse=False):
    for model, field in names:
        rows = apps.get_model(*model.split(".")).objects
        for old, new in NEW.items():
            before, after = (new, old) if reverse else (old, new)
            rows.filter(**{field: before}).update(**{field: after})


NAMES = [("campaigns.Campaign", "audience")]


class Migration(migrations.Migration):
    dependencies = [("campaigns", "0001_initial")]

    operations = [
        migrations.RunPython(partial(rename, names=NAMES), partial(rename, names=NAMES, reverse=True)),
        migrations.AlterField(
            model_name="campaign", name="audience",
            field=models.CharField(choices=[("all", "همه مشتریان"), ("credit", "مشتریان اعتباری"), ("cash", "مشتریان نقدی"), ("customers", "مشتریان مشخص")], default="all", max_length=12),
        ),
    ]
