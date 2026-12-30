from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("customers", "0002_credit_and_cash")]

    operations = [
        migrations.AlterField(model_name="registrationrequest", name="requested_type", field=models.CharField(default="", max_length=12)),
        migrations.RemoveField(model_name="registrationrequest", name="requested_type"),
    ]
