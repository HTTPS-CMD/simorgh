from django.db import migrations

FORWARD = """
CREATE FUNCTION simorgh_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$ LANGUAGE plpgsql;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON audit_logs_auditlog FOR EACH ROW EXECUTE FUNCTION simorgh_append_only();
"""
BACKWARD = """
DROP TRIGGER append_only ON audit_logs_auditlog;
DROP FUNCTION simorgh_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("audit_logs", "0001_initial")]
    operations = [migrations.RunSQL(FORWARD, BACKWARD)]
