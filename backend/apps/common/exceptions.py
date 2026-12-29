import logging

from django.core.exceptions import PermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response

logger = logging.getLogger(__name__)


class BusinessError(exceptions.APIException):
    """A rule of the business was violated. The message is shown to the user as is."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "business_rule"

    def __init__(self, message, code="business_rule", fields=None):
        super().__init__(message, code)
        self.message = message
        self.error_code = code
        self.fields = fields or {}


class ConflictError(BusinessError):
    status_code = status.HTTP_409_CONFLICT


def _first_message(detail):
    if isinstance(detail, dict):
        for value in detail.values():
            return _first_message(value)
    if isinstance(detail, (list, tuple)) and detail:
        return _first_message(detail[0])
    return str(detail) if detail else "خطا در پردازش درخواست"


def api_exception_handler(exc, context):
    # Imported here: the default permission class imports this module while rest_framework.views is loading.
    from rest_framework.views import exception_handler

    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(getattr(exc, "message_dict", None) or exc.messages)
    if isinstance(exc, IntegrityError):
        logger.warning("integrity error: %s", exc)
        exc = ConflictError("این اطلاعات قبلاً ثبت شده یا با داده‌های موجود تداخل دارد.", "conflict")
    if isinstance(exc, Http404):
        exc = exceptions.NotFound("مورد درخواستی پیدا نشد.")
    if isinstance(exc, PermissionDenied):
        exc = exceptions.PermissionDenied()
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, BusinessError):
        body = {"code": exc.error_code, "message": str(exc.message), "fields": exc.fields}
    elif isinstance(exc, exceptions.ValidationError):
        fields = response.data if isinstance(response.data, dict) else {"non_field_errors": response.data}
        body = {"code": "validation_error", "message": _first_message(response.data), "fields": fields}
    else:
        body = {"code": getattr(exc, "default_code", "error"), "message": _first_message(response.data), "fields": {}}
    headers = {k: v for k, v in response.items() if k in ("Retry-After", "WWW-Authenticate", "Allow")}
    return Response(body, status=response.status_code, headers=headers)
