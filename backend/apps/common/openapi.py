"""Keeps the generated OpenAPI document equal to what the API really returns."""

ROWS = {"type": "array", "items": {"type": "object", "additionalProperties": {}}}

# Read-only labels and links that come from an optional relation, so they can be null.
OPTIONAL = {
    "bank_account_title", "closed_by_name", "counter_account_name", "finance_employee_name", "image_url", "last_login",
    "original_number", "parent_name", "receipt_url", "reversal_of_number", "reviewed_by_name", "reviewer_name",
    "sales_employee_name", "sales_rep_name",
}
OPTIONAL_IN = {("LedgerLine", "customer_name"), ("Line", "customer_name")}


def nullable_labels(result, generator, request, public):
    for name, schema in result["components"]["schemas"].items():
        for key, prop in schema.get("properties", {}).items():
            if "type" in prop and (key in OPTIONAL or (name, key) in OPTIONAL_IN):
                prop["nullable"] = True
    return result
