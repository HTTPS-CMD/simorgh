from django.conf import settings
from rest_framework.throttling import AnonRateThrottle


class VisitorRateThrottle(AnonRateThrottle):
    """Limits visitors by address.

    The public pages are rendered by the frontend server, which would otherwise count as one very busy visitor. Nginx always sets
    X-Forwarded-For, so behind it a request without that header can only come from inside the private network.
    """

    def allow_request(self, request, view):
        if settings.TRUST_INTERNAL_REQUESTS and "HTTP_X_FORWARDED_FOR" not in request.META:
            return True
        return super().allow_request(request, view)
