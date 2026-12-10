"""Tests run without a database: the SQLAlchemy session is replaced by a mock."""

import os
from collections.abc import Iterator
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

# app.database builds its engine at import time; the engine is lazy and never connects here.
os.environ.setdefault("DATABASE_URL", "mysql+pymysql://unused:unused@127.0.0.1:1/unused")
os.environ.setdefault("JWT_SECRET", "test-secret-test-secret-test-secret-0123")
for name in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"):
    os.environ.setdefault(name, "unused")

from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, str]]:
    """No test ever sends a real email: messages land in this list instead."""
    sent: list[dict[str, str]] = []

    def fake_send(to: str, subject: str, body: str) -> None:
        sent.append({"to": to, "subject": subject, "body": body})

    monkeypatch.setattr("app.auth.service.send_email", fake_send)
    monkeypatch.setattr("app.reservations.service.send_email", fake_send)
    return sent


@pytest.fixture
def db() -> MagicMock:
    """A fake session. By default no user exists, and commit() assigns id=1 like MySQL would."""
    session = MagicMock(spec=Session)
    session.scalar.return_value = None

    def fake_commit() -> None:
        for call in session.add.call_args_list:
            call.args[0].id = 1

    session.commit.side_effect = fake_commit
    return session


@pytest.fixture
def client(db: MagicMock) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
