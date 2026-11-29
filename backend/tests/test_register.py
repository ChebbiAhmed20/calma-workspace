"""CW-1 / US 1.1: a visitor creates an account by choosing a profile.

AC: form validated · password hashed · profile required.
"""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import Profil, Role, User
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


# --- Story outcome -----------------------------------------------------------


def test_register_creates_client_with_chosen_profile(client: TestClient, db: Session) -> None:
    response = client.post(URL, json=valid_payload(profil="DEVELOPER"))

    assert response.status_code == 201
    body = response.json()
    assert body["role"] == "CLIENT"
    assert body["profil"] == "DEVELOPER"
    user = db.scalars(select(User).where(User.email == "amira@example.com")).one()
    assert user.role is Role.CLIENT
    assert user.client is not None and user.client.profil is Profil.DEVELOPER


def test_response_never_exposes_password(client: TestClient) -> None:
    body = client.post(URL, json=valid_payload()).json()

    assert "password" not in body
    assert "password_hash" not in body


# --- AC: password hashed -----------------------------------------------------


def test_password_is_stored_hashed(client: TestClient, db: Session) -> None:
    client.post(URL, json=valid_payload(password="s3cret-pass"))

    stored = db.scalars(select(User.password_hash)).one()
    assert stored != "s3cret-pass"
    assert stored.startswith("$argon2id$")
    assert verify_password("s3cret-pass", stored)


# --- AC: profile required ----------------------------------------------------


def test_missing_profile_is_rejected(client: TestClient) -> None:
    payload = valid_payload()
    del payload["profil"]

    response = client.post(URL, json=payload)

    assert response.status_code == 422


def test_unknown_profile_is_rejected(client: TestClient) -> None:
    response = client.post(URL, json=valid_payload(profil="ASTRONAUT"))

    assert response.status_code == 422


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
def test_invalid_fields_are_rejected(client: TestClient, overrides: dict[str, Any]) -> None:
    response = client.post(URL, json=valid_payload(**overrides))

    assert response.status_code == 422


def test_role_cannot_be_chosen_by_visitor(client: TestClient, db: Session) -> None:
    response = client.post(URL, json=valid_payload(role="MANAGER"))

    assert response.status_code == 422
    assert db.scalar(select(User.id)) is None


def test_phone_is_optional(client: TestClient) -> None:
    payload = valid_payload()
    del payload["phone"]

    response = client.post(URL, json=payload)

    assert response.status_code == 201
    assert response.json()["phone"] is None


def test_duplicate_email_is_rejected_case_insensitively(client: TestClient) -> None:
    assert client.post(URL, json=valid_payload()).status_code == 201

    response = client.post(URL, json=valid_payload(email="AMIRA@Example.com"))

    assert response.status_code == 409
    assert response.json() == {"detail": "An account with this email already exists."}
