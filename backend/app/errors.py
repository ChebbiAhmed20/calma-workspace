from fastapi import Request
from fastapi.responses import JSONResponse


class DomainError(Exception):
    """A broken business rule. Services raise it; they never deal with HTTP."""

    status_code = 400
    headers: dict[str, str] | None = None

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class UnauthorizedError(DomainError):
    status_code = 401
    headers = {"WWW-Authenticate": "Bearer"}  # required by the HTTP spec for 401


class ForbiddenError(DomainError):
    status_code = 403


class NotFoundError(DomainError):
    status_code = 404


class ConflictError(DomainError):
    status_code = 409


class TooManyRequestsError(DomainError):
    status_code = 429


class ServiceUnavailableError(DomainError):
    status_code = 503


class InvalidInputError(DomainError):
    """Well-formed input that breaks a business rule (e.g. a slot outside opening hours)."""

    status_code = 422


async def domain_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, DomainError)
    # Same {"detail": ...} shape as FastAPI's own errors, so the frontend reads one format.
    return JSONResponse(
        status_code=exc.status_code, content={"detail": exc.message}, headers=exc.headers
    )
