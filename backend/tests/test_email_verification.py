"""Email verification: a 6-digit code is emailed at sign-up and must be confirmed before login.

Rules: code valid 15 min · 5 wrong tries max · a new code at most once a minute.
No database and no real email: the session is a mock and emails land in `outbox` (conftest.py).
"""

import re
from datetime import datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.auth.models import Client, EmailVerification, Profil, Role, User
from app.auth.schemas import RegisterRequest
from app.auth.service import EmailNotSentError, register_client
from app.security import hash_password, verify_password

REGISTER = "/api/v1/auth/register"
VERIFY = "/api/v1/auth/verify-email"
RESEND = "/api/v1/auth/resend-code"
NOW = datetime(2026, 12, 10, 9, 0)
CODE = "123456"


def unverified_user(**pending: object) -> User:
    user = User(
        id=42,
        first_name="Amira",
        last_name="Ben Salah",
        email="amira@example.com",
        password_hash=hash_password("s3cret-pass"),
        phone=None,
        role=Role.CLIENT,
    )
    user.client = Client(profil=Profil.STUDENT)
    fields: dict[str, object] = {
        "code_hash": hash_password(CODE),
        "expires_at": NOW + timedelta(minutes=15),
        "sent_at": NOW,
        "attempts": 0,
    }
    fields.update(pending)
    user.verification = EmailVerification(**fields)
    return user


def code_in(body: str) -> str:
    match = re.search(r"\b(\d{6})\b", body)
    assert match is not None
    return match.group(1)


@pytest.fixture
def frozen_now(monkeypatch: pytest.MonkeyPatch) -> None:
    class FrozenDatetime(datetime):
        @classmethod
        def now(cls, tz: object = None) -> "FrozenDatetime":  # type: ignore[override]
            return cls(2026, 12, 10, 9, 0)

    monkeypatch.setattr("app.auth.router.datetime", FrozenDatetime)


# --- Sign-up sends a code ------------------------------------------------------


def test_register_emails_a_six_digit_code_and_stores_only_its_hash(
    db: MagicMock, outbox: list[dict[str, str]]
) -> None:
    payload = RegisterRequest(
        first_name="Amira",
        last_name="Ben Salah",
        email="Amira@Example.com",
        password="s3cret-pass",
        profil=Profil.STUDENT,
    )
    user = register_client(db, payload)

    assert len(outbox) == 1 and outbox[0]["to"] == "amira@example.com"
    code = code_in(outbox[0]["body"])
    assert user.email_verified_at is None
    assert user.verification is not None
    assert code not in user.verification.code_hash
    assert verify_password(code, user.verification.code_hash)


def test_register_saves_nothing_when_the_email_cannot_be_sent(
    db: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(*_: object) -> None:
        raise ConnectionRefusedError()

    monkeypatch.setattr("app.auth.service.send_email", broken)
    payload = RegisterRequest(
        first_name="A",
        last_name="B",
        email="a@example.com",
        password="s3cret-pass",
        profil="STUDENT",
    )

    with pytest.raises(EmailNotSentError):
        register_client(db, payload)
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_register_endpoint_answers_503_when_email_fails(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(*_: object) -> None:
        raise OSError("SMTP down")

    monkeypatch.setattr("app.auth.service.send_email", broken)
    response = client.post(
        REGISTER,
        json={
            "first_name": "A",
            "last_name": "B",
            "email": "a@example.com",
            "password": "s3cret-pass",
            "profil": "STUDENT",
        },
    )

    assert response.status_code == 503
    assert "Impossible d'envoyer" in response.json()["detail"]


# --- Verify --------------------------------------------------------------------


def test_right_code_verifies_and_logs_in(
    client: TestClient, db: MagicMock, frozen_now: None
) -> None:
    user = unverified_user()
    db.scalar.return_value = user

    response = client.post(VERIFY, json={"email": "amira@example.com", "code": CODE})

    assert response.status_code == 200
    assert response.json()["access_token"]
    assert user.email_verified_at == NOW
    assert user.verification is None
    db.commit.assert_called_once()


def test_wrong_code_counts_a_try(client: TestClient, db: MagicMock, frozen_now: None) -> None:
    user = unverified_user()
    db.scalar.return_value = user

    response = client.post(VERIFY, json={"email": "amira@example.com", "code": "000000"})

    assert response.status_code == 400
    assert response.json() == {"detail": "Code incorrect."}
    assert user.verification is not None and user.verification.attempts == 1
    assert user.email_verified_at is None


def test_expired_code_is_refused(client: TestClient, db: MagicMock, frozen_now: None) -> None:
    db.scalar.return_value = unverified_user(expires_at=NOW - timedelta(seconds=1))

    response = client.post(VERIFY, json={"email": "amira@example.com", "code": CODE})

    assert response.status_code == 400
    assert response.json() == {"detail": "Ce code a expiré. Demandez un nouveau code."}


def test_after_five_wrong_tries_even_the_right_code_is_refused(
    client: TestClient, db: MagicMock, frozen_now: None
) -> None:
    db.scalar.return_value = unverified_user(attempts=5)

    response = client.post(VERIFY, json={"email": "amira@example.com", "code": CODE})

    assert response.status_code == 429
    assert response.json() == {"detail": "Trop d'essais. Demandez un nouveau code."}


def test_unknown_email_gives_the_wrong_code_message(client: TestClient, db: MagicMock) -> None:
    db.scalar.return_value = None

    response = client.post(VERIFY, json={"email": "nobody@example.com", "code": CODE})

    assert response.status_code == 400
    assert response.json() == {"detail": "Code incorrect."}


def test_already_verified_email_cannot_get_a_token_with_any_code(
    client: TestClient, db: MagicMock
) -> None:
    user = unverified_user()
    user.email_verified_at = NOW
    db.scalar.return_value = user

    response = client.post(VERIFY, json={"email": "amira@example.com", "code": "999999"})

    assert response.status_code == 409


@pytest.mark.parametrize("code", ["12345", "1234567", "abcdef", ""])
def test_code_must_be_six_digits(client: TestClient, db: MagicMock, code: str) -> None:
    response = client.post(VERIFY, json={"email": "amira@example.com", "code": code})

    assert response.status_code == 422
    db.scalar.assert_not_called()


# --- Resend --------------------------------------------------------------------


def test_resend_replaces_the_code_and_resets_tries(
    client: TestClient, db: MagicMock, outbox: list[dict[str, str]], frozen_now: None
) -> None:
    user = unverified_user(sent_at=NOW - timedelta(minutes=2), attempts=5)
    old_hash = user.verification.code_hash  # type: ignore[union-attr]
    db.scalar.return_value = user

    response = client.post(RESEND, json={"email": "amira@example.com"})

    assert response.status_code == 204
    assert len(outbox) == 1
    pending = user.verification
    assert pending is not None and pending.code_hash != old_hash and pending.attempts == 0
    assert verify_password(code_in(outbox[0]["body"]), pending.code_hash)
    assert pending.expires_at == NOW + timedelta(minutes=15)


def test_resend_within_a_minute_is_refused(
    client: TestClient, db: MagicMock, outbox: list[dict[str, str]], frozen_now: None
) -> None:
    db.scalar.return_value = unverified_user(sent_at=NOW - timedelta(seconds=30))

    response = client.post(RESEND, json={"email": "amira@example.com"})

    assert response.status_code == 429
    assert outbox == []


@pytest.mark.parametrize("verified", [False, True], ids=["unknown-email", "already-verified"])
def test_resend_says_nothing_about_other_accounts(
    client: TestClient, db: MagicMock, outbox: list[dict[str, str]], verified: bool
) -> None:
    if verified:
        user = unverified_user()
        user.email_verified_at = NOW
        db.scalar.return_value = user

    response = client.post(RESEND, json={"email": "someone@example.com"})

    assert response.status_code == 204
    assert outbox == []
