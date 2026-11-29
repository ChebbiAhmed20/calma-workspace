from fastapi import Request
from fastapi.responses import JSONResponse


class DomainError(Exception):
    """A broken business rule. Services raise it; they never deal with HTTP."""

    status_code = 400

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class ConflictError(DomainError):
    status_code = 409


async def domain_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, DomainError)
    # Same {"detail": ...} shape as FastAPI's own errors, so the frontend reads one format.
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})
