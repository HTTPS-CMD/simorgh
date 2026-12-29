from django.db import migrations

FORWARD = """
CREATE FUNCTION simorgh_guard_entry() RETURNS trigger AS $$
DECLARE d numeric; c numeric;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status = 'posted' THEN
            RAISE EXCEPTION 'journal entries are inserted as drafts' USING ERRCODE = 'restrict_violation';
        END IF;
        RETURN NEW;
    END IF;
    IF OLD.status = 'posted' THEN
        RAISE EXCEPTION 'posted journal entry % is immutable', OLD.number USING ERRCODE = 'restrict_violation';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    IF NEW.status = 'posted' THEN
        SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0) INTO d, c FROM accounting_journalentryline WHERE entry_id = NEW.id;
        IF d <> c OR d = 0 OR d <> NEW.total THEN
            RAISE EXCEPTION 'journal entry % is not balanced', NEW.number USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER guard_entry BEFORE INSERT OR UPDATE OR DELETE ON accounting_journalentry FOR EACH ROW EXECUTE FUNCTION simorgh_guard_entry();

CREATE FUNCTION simorgh_guard_line() RETURNS trigger AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND EXISTS (SELECT 1 FROM accounting_journalentry WHERE id = OLD.entry_id AND status = 'posted') THEN
        RAISE EXCEPTION 'lines of a posted journal entry are immutable' USING ERRCODE = 'restrict_violation';
    END IF;
    IF TG_OP <> 'DELETE' AND EXISTS (SELECT 1 FROM accounting_journalentry WHERE id = NEW.entry_id AND status = 'posted') THEN
        RAISE EXCEPTION 'lines of a posted journal entry are immutable' USING ERRCODE = 'restrict_violation';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER guard_line BEFORE INSERT OR UPDATE OR DELETE ON accounting_journalentryline FOR EACH ROW EXECUTE FUNCTION simorgh_guard_line();
"""
BACKWARD = """
DROP TRIGGER guard_line ON accounting_journalentryline;
DROP FUNCTION simorgh_guard_line();
DROP TRIGGER guard_entry ON accounting_journalentry;
DROP FUNCTION simorgh_guard_entry();
"""


class Migration(migrations.Migration):
    dependencies = [("accounting", "0001_initial")]
    operations = [migrations.RunSQL(FORWARD, BACKWARD)]
