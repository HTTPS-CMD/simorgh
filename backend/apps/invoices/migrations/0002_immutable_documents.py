from django.db import migrations

FORWARD = """
CREATE FUNCTION simorgh_guard_invoice() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'issued documents cannot be deleted' USING ERRCODE = 'restrict_violation';
    END IF;
    IF (to_jsonb(NEW) - ARRAY['status', 'share_expires_at', 'share_token', 'updated_at'])
       <> (to_jsonb(OLD) - ARRAY['status', 'share_expires_at', 'share_token', 'updated_at']) THEN
        RAISE EXCEPTION 'issued document % is immutable', OLD.number USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER guard_invoice BEFORE UPDATE OR DELETE ON invoices_invoice FOR EACH ROW EXECUTE FUNCTION simorgh_guard_invoice();

CREATE FUNCTION simorgh_guard_invoice_item() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'issued documents cannot be deleted' USING ERRCODE = 'restrict_violation';
    END IF;
    -- Removing a line from an order only clears the link of older proformas.
    IF (to_jsonb(NEW) - 'order_item_id') <> (to_jsonb(OLD) - 'order_item_id') OR NEW.order_item_id IS NOT NULL THEN
        RAISE EXCEPTION 'issued document lines are immutable' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER guard_invoice_item BEFORE UPDATE OR DELETE ON invoices_invoiceitem FOR EACH ROW EXECUTE FUNCTION simorgh_guard_invoice_item();
"""
BACKWARD = """
DROP TRIGGER guard_invoice_item ON invoices_invoiceitem;
DROP FUNCTION simorgh_guard_invoice_item();
DROP TRIGGER guard_invoice ON invoices_invoice;
DROP FUNCTION simorgh_guard_invoice();
"""


class Migration(migrations.Migration):
    dependencies = [("invoices", "0001_initial")]
    operations = [migrations.RunSQL(FORWARD, BACKWARD)]
