"""CW-1 / US 1.1: a visitor creates an account by choosing a profile.

AC: form validated · password hashed · profile required.
No database: the session is a mock (see conftest.py).
"""

from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.auth.models import Profil, Role, User
from app.auth.schemas import RegisterRequest
from app.auth.service import EmailTakenError, register_client
from app.security import verify_password

URL = "/api/v1/auth/register"


def valid_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "first_name": "Amira",
        "last_name": "Ben Salah",
        "email": "amira@example.com",
        "password": "s3cret-pass",
        "phone": "+216 20 123 456",
        "profil": "STUDENT",
    }
    payload.update(overrides)
    return payload


def added_user(db: MagicMock) -> User:
    user = db.add.call_args.args[0]
    assert isinstance(user, User)
    return user


# --- Story outcome (service) -------------------------------------------------


def test_register_creates_client_with_chosen_profile(db: MagicMock) -> None:
    user = register_client(db, RegisterRequest(**valid_payload(profil="DEVELOPER")))

    assert user.role is Role.CLIENT
    assert user.client is not None and user.client.profil is Profil.DEVELOPER
    db.add.assert_called_once_with(user)
    db.commit.assert_called_once()


def test_email_is_stored_lowercase(db: MagicMock) -> None:
    user = register_client(db, RegisterRequest(**valid_payload(email="AMIRA@Example.com")))

    assert user.email == "amira@example.com"


# --- AC: password hashed -----------------------------------------------------


def test_password_is_stored_hashed(db: MagicMock) -> None:
    user = register_client(db, RegisterRequest(**valid_payload(password="s3cret-pass")))

    assert user.password_hash != "s3cret-pass"
    assert user.password_hash.startswith("$argon2id$")
    assert verify_password("s3cret-pass", user.password_hash)


# --- API ---------------------------------------------------------------------


def test_register_endpoint_returns_created_client(client: TestClient, db: MagicMock) -> None:
    response = client.post(URL, json=valid_payload(profil="DEVELOPER"))

    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "first_name": "Amira",
        "last_name": "Ben Salah",
        "email": "amira@example.com",
        "phone": "+216 20 123 456",
        "role": "CLIENT",
        "profil": "DEVELOPER",
    }
    assert added_user(db).role is Role.CLIENT


def test_response_never_exposes_password(client: TestClient) -> None:
    body = client.post(URL, json=valid_payload()).json()

    assert "password" not in body
    assert "password_hash" not in body


def test_phone_is_optional(client: TestClient) -> None:
    payload = valid_payload()
    del payload["phone"]

    response = client.post(URL, json=payload)

    assert response.status_code == 201
    assert response.json()["phone"] is None


# --- AC: profile required ----------------------------------------------------


def test_missing_profile_is_rejected(client: TestClient, db: MagicMock) -> None:
    payload = valid_payload()
    del payload["profil"]

    response = client.post(URL, json=payload)

    assert response.status_code == 422
    db.add.assert_not_called()


def test_unknown_profile_is_rejected(client: TestClient, db: MagicMock) -> None:
    response = client.post(URL, json=valid_payload(profil="ASTRONAUT"))

    assert response.status_code == 422
    db.add.assert_not_called()


# --- AC: form validated ------------------------------------------------------


@pytest.mark.parametrize(
    "overrides",
    [
        {"email": "not-an-email"},
        {"password": "short"},
        {"first_name": ""},
        {"last_name": "   "},
        {"phone": "call me"},
        {"first_name": "x" * 51},
    ],
    ids=["bad-email", "short-pwd", "empty-first", "blank-last", "bad-phone", "long-name"],
)
def test_invalid_fields_are_rejected(
    client: TestClient, db: MagicMock, overrides: dict[str, Any]
) -> None:
    response = client.post(URL, json=valid_payload(**overrides))

    assert response.status_code == 422
    db.add.assert_not_called()


def test_role_cannot_be_chosen_by_visitor(client: TestClient, db: MagicMock) -> None:
    response = client.post(URL, json=valid_payload(role="MANAGER"))

    assert response.status_code == 422
    db.add.assert_not_called()


def test_duplicate_email_is_rejected(client: TestClient, db: MagicMock) -> None:
    db.scalar.return_value = 7  # an existing user id

    response = client.post(URL, json=valid_payload())

    assert response.status_code == 409
    assert response.json() == {"detail": "Un compte existe déjà avec cet email."}
    db.add.assert_not_called()


def test_concurrent_duplicate_rejected_by_unique_constraint(db: MagicMock) -> None:
    # Both sign-ups passed the lookup; MySQL's UNIQUE(email) rejects the second commit.
    db.commit.side_effect = IntegrityError("INSERT", {}, Exception("Duplicate entry"))

    with pytest.raises(EmailTakenError):
        register_client(db, RegisterRequest(**valid_payload()))
    db.rollback.assert_called_once()
