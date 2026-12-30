from django.db import migrations, models

# The two customer groups are now "credit" and "cash". Prices, orders and access stay with the customers who had them.
NEW = {"retailer": "credit", "technician": "cash"}
LABELS = {"retailer": "فروشنده", "technician": "تعمیرکار"}


def forward(apps, schema_editor):
    for old, new in NEW.items():
        apps.get_model("customers", "CustomerProfile").objects.filter(customer_type=old).update(customer_type=new)
    # Applicants no longer choose a type. What earlier ones chose is kept as a line of text.
    for request in apps.get_model("customers", "RegistrationRequest").objects.exclude(requested_type=""):
        line = f"نوع همکاری اعلام‌شده هنگام ثبت‌نام: {LABELS.get(request.requested_type, request.requested_type)}"
        request.description = f"{request.description}\n{line}".strip()
        request.save(update_fields=["description"])


def backward(apps, schema_editor):
    for old, new in NEW.items():
        apps.get_model("customers", "CustomerProfile").objects.filter(customer_type=new).update(customer_type=old)


class Migration(migrations.Migration):
    # Data and columns change in separate steps, because PostgreSQL refuses to alter a table with pending row changes.
    dependencies = [("customers", "0001_initial")]

    operations = [
        migrations.RunPython(forward, backward),
        migrations.AlterField(
            model_name="customerprofile", name="customer_type",
            field=models.CharField(blank=True, choices=[("credit", "اعتباری"), ("cash", "نقدی")], db_index=True, max_length=12),
        ),
    ]
