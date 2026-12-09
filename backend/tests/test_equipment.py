"""CW-9 / US 2.1: the manager keeps the equipment catalogue (AC: manage equipment)."""

from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.auth.models import Role, User
from app.main import app
from app.rooms.models import Equipment
from app.security import get_current_user

EQUIPMENT = "/api/v1/equipment"


@pytest.fixture
def manager(client: TestClient) -> TestClient:
    user = User(id=7, email="m@calma.tn", first_name="A", last_name="B", role=Role.MANAGER)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


def test_list_equipment(manager: TestClient, db: MagicMock) -> None:
    db.scalars.return_value.all.return_value = [Equipment(id=1, name="Projecteur")]

    response = manager.get(EQUIPMENT)

    assert response.status_code == 200
    assert response.json() == [{"id": 1, "name": "Projecteur"}]


def test_listing_equipment_requires_login(client: TestClient) -> None:
    assert client.get(EQUIPMENT).status_code == 401


def test_add_equipment(manager: TestClient, db: MagicMock) -> None:
    response = manager.post(EQUIPMENT, json={"name": "  Projecteur "})

    assert response.status_code == 201
    assert response.json() == {"id": 1, "name": "Projecteur"}
    db.commit.assert_called_once()


def test_add_equipment_with_taken_name_is_409(manager: TestClient, db: MagicMock) -> None:
    db.scalar.return_value = 1
    assert manager.post(EQUIPMENT, json={"name": "Projecteur"}).status_code == 409
    db.commit.assert_not_called()


def test_concurrent_duplicate_equipment_is_409(manager: TestClient, db: MagicMock) -> None:
    db.commit.side_effect = IntegrityError("INSERT", {}, Exception("Duplicate entry"))
    assert manager.post(EQUIPMENT, json={"name": "Projecteur"}).status_code == 409
    db.rollback.assert_called_once()


@pytest.mark.parametrize("body", [{"name": ""}, {"name": "x" * 101}, {}, {"name": "A", "id": 3}])
def test_invalid_equipment_is_422(manager: TestClient, body: dict[str, object]) -> None:
    assert manager.post(EQUIPMENT, json=body).status_code == 422


def test_delete_equipment(manager: TestClient, db: MagicMock) -> None:
    item = Equipment(id=1, name="Projecteur")
    db.get.return_value = item

    assert manager.delete(f"{EQUIPMENT}/1").status_code == 204
    db.delete.assert_called_once_with(item)
    db.commit.assert_called_once()


def test_delete_unknown_equipment_is_404(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    assert manager.delete(f"{EQUIPMENT}/9").status_code == 404
