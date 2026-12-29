from django.db import migrations

FORWARD = """
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON inventory_stockmovement FOR EACH ROW EXECUTE FUNCTION simorgh_append_only();
"""
BACKWARD = """
DROP TRIGGER append_only ON inventory_stockmovement;
"""


class Migration(migrations.Migration):
    dependencies = [("inventory", "0001_initial"), ("audit_logs", "0002_append_only")]
    operations = [migrations.RunSQL(FORWARD, BACKWARD)]
