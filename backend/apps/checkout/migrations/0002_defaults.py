from django.db import migrations

METHODS = [
    ("paystar", "پرداخت اینترنتی", "پرداخت با همهٔ کارت‌های عضو شتاب"),
    ("card_to_card", "کارت به کارت", "واریز به کارت شرکت و فرستادن رسید"),
]


def forwards(apps, schema_editor):
    from apps.checkout.banking import detect_bank, is_valid_card

    Method, Card = apps.get_model("checkout", "PaymentMethod"), apps.get_model("checkout", "PaymentCard")
    # Accounts that customers already pay into by card keep working: each one becomes a card.
    accounts = apps.get_model("accounting", "BankAccount").objects.filter(is_active=True, show_to_customers=True).exclude(card_number="")
    made = 0
    for account in accounts:
        if is_valid_card(account.card_number) and not Card.objects.filter(number=account.card_number).exists():
            Card.objects.create(number=account.card_number, holder_name=account.holder_name or account.title, bank=detect_bank(account.card_number),
                                iban=account.iban, bank_account=account, sort_order=made)
            made += 1
    for position, (code, title, description) in enumerate(METHODS):
        Method.objects.get_or_create(code=code, defaults={
            "title": title, "description": description, "sort_order": position, "is_enabled": code == "card_to_card" and made > 0})
    # The finance manager already approves payments; the new permission belongs to the same job.
    Permission, Role = apps.get_model("permissions", "Permission"), apps.get_model("permissions", "Role")
    role = Role.objects.filter(code="finance_manager").first()
    if role:
        permission, _ = Permission.objects.get_or_create(code="payments.settings", defaults={
            "name": "تنظیم روش‌های پرداخت و درگاه", "module": "finance", "module_name": "مالی"})
        apps.get_model("permissions", "RolePermission").objects.get_or_create(role=role, permission=permission)


class Migration(migrations.Migration):
    dependencies = [("checkout", "0001_initial"), ("permissions", "0002_credit_and_cash")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
