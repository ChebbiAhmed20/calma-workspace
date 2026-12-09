"""CW-7 / US 1.2: a user logs in securely to reach their space.

AC: login/password works · a session token is generated.
No database: the session is a mock (see conftest.py).
"""

from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import jwt
import pytest
from fastapi.testclient import TestClient

from app.auth.models import Client, Profil, Role, User
from app.config import get_settings
from app.security import create_access_token, hash_password

LOGIN = "/api/v1/auth/login"
ME = "/api/v1/auth/me"
PASSWORD = "s3cret-pass"


@pytest.fixture
def user() -> User:
    user = User(
        id=42,
        first_name="Amira",
        last_name="Ben Salah",
        email="amira@example.com",
        password_hash=hash_password(PASSWORD),
        phone=None,
        role=Role.CLIENT,
        email_verified_at=datetime(2026, 1, 1, 9, 0),
    )
    user.client = Client(profil=Profil.STUDENT)
    return user


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def signed(payload: dict[str, object], secret: str | None = None) -> str:
    return jwt.encode(payload, secret or get_settings().jwt_secret, algorithm="HS256")


# --- AC: login/password works ------------------------------------------------


def test_login_with_correct_password_returns_token_and_user(
    client: TestClient, db: MagicMock, user: User
) -> None:
    db.scalar.return_value = user

    response = client.post(LOGIN, json={"email": "amira@example.com", "password": PASSWORD})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["id"] == 42
    assert body["user"]["role"] == "CLIENT"
    assert "password_hash" not in body["user"]


def test_login_email_is_case_insensitive(client: TestClient, db: MagicMock, user: User) -> None:
    db.scalar.return_value = user

    response = client.post(LOGIN, json={"email": "AMIRA@Example.com", "password": PASSWORD})

    assert response.status_code == 200
    query = db.scalar.call_args.args[0]
    assert "amira@example.com" in query.compile().params.values()


def test_wrong_password_is_rejected(client: TestClient, db: MagicMock, user: User) -> None:
    db.scalar.return_value = user

    response = client.post(LOGIN, json={"email": "amira@example.com", "password": "wrong-pass"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Email ou mot de passe incorrect."}
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_unverified_email_cannot_log_in(client: TestClient, db: MagicMock, user: User) -> None:
    user.email_verified_at = None
    db.scalar.return_value = user

    response = client.post(LOGIN, json={"email": "amira@example.com", "password": PASSWORD})

    assert response.status_code == 403
    assert response.json() == {"detail": "Vérifiez votre adresse email avant de vous connecter."}


def test_unknown_email_gives_the_same_error(client: TestClient, db: MagicMock) -> None:
    db.scalar.return_value = None

    response = client.post(LOGIN, json={"email": "nobody@example.com", "password": PASSWORD})

    assert response.status_code == 401
    assert response.json() == {"detail": "Email ou mot de passe incorrect."}


@pytest.mark.parametrize(
    "body",
    [{"email": "not-an-email", "password": PASSWORD}, {"email": "a@b.com"}, {}],
    ids=["bad-email", "no-password", "empty"],
)
def test_invalid_login_body_is_rejected(client: TestClient, body: dict[str, str]) -> None:
    assert client.post(LOGIN, json=body).status_code == 422


# --- AC: session token generated ---------------------------------------------


def test_token_identifies_user_and_expires_after_60_minutes(user: User) -> None:
    payload = jwt.decode(
        create_access_token(user.id), get_settings().jwt_secret, algorithms=["HS256"]
    )

    assert payload["sub"] == "42"
    assert payload["exp"] - payload["iat"] == 60 * 60


def test_me_with_valid_token_returns_the_user(
    client: TestClient, db: MagicMock, user: User
) -> None:
    db.get.return_value = user

    response = client.get(ME, headers=bearer(create_access_token(user.id)))

    assert response.status_code == 200
    assert response.json()["email"] == "amira@example.com"
    assert response.json()["profil"] == "STUDENT"
    db.get.assert_called_once_with(User, 42)


def test_me_without_token_is_rejected(client: TestClient) -> None:
    response = client.get(ME)

    assert response.status_code == 401
    assert response.json() == {"detail": "Vous devez être connecté."}


def test_expired_token_is_rejected(client: TestClient, db: MagicMock, user: User) -> None:
    db.get.return_value = user
    past = datetime.now(UTC) - timedelta(minutes=61)
    token = signed({"sub": "42", "iat": past, "exp": past + timedelta(minutes=60)})

    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 401
    db.get.assert_not_called()


@pytest.mark.parametrize(
    "token",
    [
        "not-a-jwt",
        signed({"sub": "42", "exp": datetime.now(UTC) + timedelta(hours=1)}, "x" * 40),
        signed({"sub": "42"}),  # no expiry
        signed({"sub": "abc", "exp": datetime.now(UTC) + timedelta(hours=1)}),
    ],
    ids=["garbage", "forged-secret", "no-exp", "bad-sub"],
)
def test_invalid_tokens_are_rejected(client: TestClient, db: MagicMock, token: str) -> None:
    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 401
    db.get.assert_not_called()


def test_token_of_deleted_user_is_rejected(client: TestClient, db: MagicMock) -> None:
    db.get.return_value = None

    response = client.get(ME, headers=bearer(create_access_token(42)))

    assert response.status_code == 401
