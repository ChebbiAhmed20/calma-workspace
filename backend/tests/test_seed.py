"""seed.py creates staff accounts (the only way to get a MANAGER or an agent)."""

from unittest.mock import MagicMock

import pytest

from app.auth.models import Role
from app.security import verify_password
from seed import create_staff


def test_creates_a_manager_with_hashed_password(db: MagicMock) -> None:
    user = create_staff(db, Role.MANAGER, " Boss@Calma.tn ", "Calma", "Staff", "long-password")

    assert user is not None
    assert user.role is Role.MANAGER
    assert user.email == "boss@calma.tn"
    assert user.password_hash != "long-password"
    assert verify_password("long-password", user.password_hash)
    assert user.email_verified_at is not None  # staff never need the email code
    db.add.assert_called_once_with(user)
    db.commit.assert_called_once()


def test_existing_email_changes_nothing(db: MagicMock) -> None:
    db.scalar.return_value = 1

    assert create_staff(db, Role.MANAGER, "boss@calma.tn", "A", "B", "long-password") is None
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_refuses_to_create_a_client(db: MagicMock) -> None:
    with pytest.raises(ValueError):
        create_staff(db, Role.CLIENT, "c@calma.tn", "A", "B", "long-password")
    db.add.assert_not_called()
