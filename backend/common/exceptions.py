import logging
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger("spotter.api")


class AppBaseError(Exception):
    """Base application error with structured code and HTTP status."""

    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    code = "internal_error"

    def __init__(self, message, code=None, status_code=None, details=None):
        super().__init__(message)
        self.message = str(message)
        if code:
            self.code = code
        if status_code:
            self.status_code = status_code
        self.details = details or {}


class ConfigurationError(AppBaseError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    code = "configuration_error"


class ExternalAPIError(AppBaseError):
    status_code = status.HTTP_502_BAD_GATEWAY
    code = "external_api_error"

    def __init__(self, service, message, status_code=status.HTTP_502_BAD_GATEWAY, details=None):
        super().__init__(
            message=f"{service}: {message}",
            code=f"{service.lower().replace(' ', '_')}_error",
            status_code=status_code,
            details={"service": service, **(details or {})},
        )


class DatabaseUnavailableError(AppBaseError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    code = "database_unavailable"


class ResourceNotFoundError(AppBaseError):
    status_code = status.HTTP_404_NOT_FOUND
    code = "not_found"


def custom_exception_handler(exc, context):
    """Normalize DRF and domain exceptions into consistent JSON without secret leakage."""
    if isinstance(exc, AppBaseError):
        logger.warning(
            "Application error [%s]: %s",
            exc.code,
            exc.message,
            extra={"code": exc.code, "status_code": exc.status_code},
        )
        return Response(
            {
                "error": exc.message,
                "code": exc.code,
                "details": exc.details,
            },
            status=exc.status_code,
        )

    response = exception_handler(exc, context)
    if response is not None:
        return Response(
            {
                "error": "Request validation or processing failed.",
                "code": "request_error",
                "details": response.data,
            },
            status=response.status_code,
        )

    logger.exception("Unhandled server exception")
    return Response(
        {
            "error": "An unexpected server error occurred.",
            "code": "internal_server_error",
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
