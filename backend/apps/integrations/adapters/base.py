"""
Contract between Simorgh and Parsian. Nothing outside this package may know how Parsian works.

No real adapter exists yet. Writing one needs the Parsian version, the vendor's official documentation of a supported
interface, and access to a test installation. See docs/PARSIAN_INTEGRATION.md.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal


class AdapterError(Exception):
    """retryable=False means a person has to fix something first."""

    def __init__(self, message, retryable=False):
        super().__init__(message)
        self.retryable = retryable


class AdapterTimeout(AdapterError):
    """The request may or may not have been executed. The caller must look the document up before trying again."""

    def __init__(self, message="پاسخی از پارسیان دریافت نشد."):
        super().__init__(message, retryable=True)


@dataclass(frozen=True)
class ExternalProduct:
    code: str
    name: str
    quantity: int
    barcode: str = ""
    warehouse: str = ""
    price: Decimal | None = None
    updated_at: datetime | None = None


@dataclass(frozen=True)
class DocumentLine:
    external_code: str
    name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


@dataclass(frozen=True)
class SalesDocument:
    idempotency_key: str
    order_number: str
    customer_code: str
    customer_name: str
    lines: tuple[DocumentLine, ...]
    tax: Decimal
    shipping: Decimal
    total: Decimal
    reserve_stock: bool


class ParsianAdapter(ABC):
    code: str
    label: str
    is_real = False

    def __init__(self, config):
        self.config = config

    @abstractmethod
    def health_check(self) -> str:
        """Returns a short description of the connected system, or raises AdapterError."""

    @abstractmethod
    def fetch_products(self) -> list[ExternalProduct]: ...

    @abstractmethod
    def find_document(self, idempotency_key: str) -> str | None:
        """External id of a document created earlier with this key. This is what makes retries safe."""

    @abstractmethod
    def create_order(self, document: SalesDocument) -> str: ...

    @abstractmethod
    def update_order(self, external_id: str, document: SalesDocument) -> str: ...

    @abstractmethod
    def cancel_order(self, external_id: str, idempotency_key: str) -> str: ...

    @abstractmethod
    def create_delivery(self, external_id: str, document: SalesDocument) -> str:
        """The only operation that may lower the real stock in Parsian, always through a traceable document."""
