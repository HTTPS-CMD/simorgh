from django.core.cache import cache

from .base import AdapterError, AdapterTimeout, ExternalProduct, ParsianAdapter

KEY = "parsian-mock"


class MockAdapter(ParsianAdapter):
    """For development and tests only. Keeps its state in the cache and can simulate failures."""

    code = "mock"
    label = "شبیه‌ساز (فقط توسعه و تست)"

    @staticmethod
    def state():
        return cache.get(KEY) or {"products": [], "documents": {}, "fail": None, "calls": 0}

    @staticmethod
    def save(state):
        cache.set(KEY, state, None)

    @classmethod
    def reset(cls, **values):
        cls.save({"products": [], "documents": {}, "fail": None, "calls": 0} | values)

    def _guard(self):
        """fail: 'down' before execution, 'timeout_after' after the document is stored, 'invalid' permanent."""
        fail = self.state()["fail"]
        if fail == "down":
            raise AdapterError("شبیه‌ساز: ارتباط برقرار نیست.", retryable=True)
        if fail == "invalid":
            raise AdapterError("شبیه‌ساز: سند پذیرفته نشد.")

    def health_check(self):
        self._guard()
        return self.label

    def fetch_products(self):
        self._guard()
        return [ExternalProduct(**p) for p in self.state()["products"]]

    def find_document(self, idempotency_key):
        self._guard()
        document = self.state()["documents"].get(idempotency_key)
        return document["id"] if document else None

    def _store(self, key, data):
        self._guard()
        state = self.state()
        state["calls"] += 1
        # Deliberately does not de-duplicate, so tests notice when the service sends something twice.
        key = key if key not in state["documents"] else f"{key}#dup{state['calls']}"
        state["documents"][key] = {"id": f"MOCK-{len(state['documents']) + 1}", **data}
        self.save(state)
        if state["fail"] == "timeout_after":
            raise AdapterTimeout()
        return state["documents"][key]["id"]

    def create_order(self, document):
        return self._store(document.idempotency_key, {"type": "order", "total": str(document.total), "reserve": document.reserve_stock})

    def update_order(self, external_id, document):
        return self._store(document.idempotency_key, {"type": "update", "of": external_id, "total": str(document.total)})

    def cancel_order(self, external_id, idempotency_key):
        return self._store(idempotency_key, {"type": "cancel", "of": external_id})

    def create_delivery(self, external_id, document):
        return self._store(document.idempotency_key, {"type": "delivery", "of": external_id, "total": str(document.total)})
