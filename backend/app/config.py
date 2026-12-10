from datetime import time
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from environment variables or backend/.env. No defaults for secrets."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    # Signs login tokens. Anyone who knows it can forge a token, so it is required and long.
    jwt_secret: str = Field(min_length=32)
    access_token_minutes: int = 60

    # Center-wide booking rules (one value for the whole center).
    opening_time: time = time(8, 0)
    closing_time: time = time(20, 0)
    buffer_minutes: int = Field(default=15, ge=0)  # free gap kept between two reservations
    max_duration_minutes: int = Field(default=720, ge=1)  # 12 h = the full opening day

    # Uploaded room photos live here, served under /api/v1/uploads. Default: backend/uploads
    # (absolute, so it does not depend on the folder uvicorn is started from).
    upload_dir: Path = Path(__file__).resolve().parents[1] / "uploads"
    # US 4.3: every generated receipt is saved here as an HTML file. Default: backend/receipts
    receipts_dir: Path = Path(__file__).resolve().parents[1] / "receipts"

    # Outgoing email (verification codes). Required: the app does not start without them.
    smtp_host: str
    smtp_port: int = 587
    smtp_user: str
    smtp_password: str
    smtp_from: str
    smtp_starttls: bool = True  # encrypt the connection (needed by Gmail, Outlook…)


@lru_cache
def get_settings() -> Settings:
    return Settings()
