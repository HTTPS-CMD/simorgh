from contextvars import ContextVar

from django.conf import settings

_request = ContextVar("simorgh_request", default=None)


def current_request():
    return _request.get()


def client_ip(request):
    """Trust only the address appended by our own proxies (NUM_PROXIES from the right)."""
    if request is None:
        return None
    forwarded = [p.strip() for p in request.META.get("HTTP_X_FORWARDED_FOR", "").split(",") if p.strip()]
    proxies = settings.REST_FRAMEWORK["NUM_PROXIES"]
    if forwarded and proxies:
        return forwarded[-min(proxies, len(forwarded))]
    return request.META.get("REMOTE_ADDR")


class RequestContextMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = _request.set(request)
        try:
            return self.get_response(request)
        finally:
            _request.reset(token)
