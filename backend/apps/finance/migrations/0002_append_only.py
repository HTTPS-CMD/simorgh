from django.db import migrations

FORWARD = """
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON finance_financialtransaction FOR EACH ROW EXECUTE FUNCTION simorgh_append_only();
"""
BACKWARD = """
DROP TRIGGER append_only ON finance_financialtransaction;
"""


class Migration(migrations.Migration):
    dependencies = [("finance", "0001_initial"), ("audit_logs", "0002_append_only")]
    operations = [migrations.RunSQL(FORWARD, BACKWARD)]
