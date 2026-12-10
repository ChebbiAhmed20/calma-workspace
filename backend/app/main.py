"""Run with: uvicorn app.main:app --reload   (from backend/)"""

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.auth.router import router as auth_router
from app.config import get_settings
from app.errors import DomainError, domain_error_handler
from app.payments.router import router as payments_router
from app.reservations.router import router as reservations_router
from app.rooms.router import router as rooms_router

app = FastAPI(title="Calma WorkSpace API", version="0.1.0")
app.add_exception_handler(DomainError, domain_error_handler)
app.include_router(auth_router, prefix="/api/v1")
app.include_router(rooms_router, prefix="/api/v1")
app.include_router(reservations_router, prefix="/api/v1")
app.include_router(payments_router, prefix="/api/v1")

# Uploaded room photos (see app/rooms/photos.py). The folder is created if missing.
_uploads = get_settings().upload_dir
_uploads.mkdir(parents=True, exist_ok=True)
app.mount("/api/v1/uploads", StaticFiles(directory=_uploads), name="uploads")
