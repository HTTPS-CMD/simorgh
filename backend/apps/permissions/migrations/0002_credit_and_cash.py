from django.db import migrations

ROLES = [("retailer", "فروشنده", "credit", "مشتری اعتباری"), ("technician", "تعمیرکار", "cash", "مشتری نقدی")]


def forward(apps, schema_editor):
    """The roles keep their permissions and users. A name the company changed itself is left alone."""
    roles = apps.get_model("permissions", "Role").objects
    for old, old_name, new, name in ROLES:
        roles.filter(code=old, name=old_name).update(name=name)
        roles.filter(code=old).update(code=new)


def backward(apps, schema_editor):
    roles = apps.get_model("permissions", "Role").objects
    for old, old_name, new, name in ROLES:
        roles.filter(code=new, name=name).update(name=old_name)
        roles.filter(code=new).update(code=old)


class Migration(migrations.Migration):
    dependencies = [("permissions", "0001_initial")]

    operations = [migrations.RunPython(forward, backward)]
