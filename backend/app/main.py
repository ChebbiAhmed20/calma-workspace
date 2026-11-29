"""Run with: uvicorn app.main:app --reload   (from backend/)"""

from fastapi import FastAPI

from app.auth.router import router as auth_router
from app.errors import DomainError, domain_error_handler

app = FastAPI(title="Calma WorkSpace API", version="0.1.0")
app.add_exception_handler(DomainError, domain_error_handler)
app.include_router(auth_router, prefix="/api/v1")
