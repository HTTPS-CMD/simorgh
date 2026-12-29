from django.conf import settings

from .base import AdapterError, AdapterTimeout, ParsianAdapter
from .mock import MockAdapter
from .unconfigured import UnconfiguredAdapter

ADAPTERS = {a.code: a for a in (UnconfiguredAdapter, MockAdapter)}


def available_adapters():
    return [a for a in ADAPTERS.values() if a.code != "mock" or settings.PARSIAN_ALLOW_MOCK]


def get_adapter(config) -> ParsianAdapter:
    allowed = {a.code: a for a in available_adapters()}
    return allowed.get(config.adapter, UnconfiguredAdapter)(config)


__all__ = ["AdapterError", "AdapterTimeout", "ParsianAdapter", "available_adapters", "get_adapter"]
