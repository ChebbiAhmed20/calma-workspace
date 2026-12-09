"""CW-9 / US 2.1: the manager adds, edits and deletes rooms and their equipment.

AC: create/edit/delete a room · define capacity and type · manage equipment.
No database: the session is a mock (see conftest.py).
"""

from collections.abc import Iterator
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.auth.models import Role, User
from app.main import app
from app.rooms.models import Equipment, Salle, SalleType
from app.security import get_current_user

SALLES = "/api/v1/salles"
EQUIPMENT = "/api/v1/equipment"

VALID = {
    "name": "Salle Atlas",
    "type": "MEETING",
    "capacity": 8,
    "hourly_rate": "15.50",
    "daily_rate": "100",
    "equipment_ids": [],
}


def login_as(role: Role) -> None:
    user = User(id=7, email="x@calma.tn", first_name="A", last_name="B", role=role)
    app.dependency_overrides[get_current_user] = lambda: user


@pytest.fixture
def manager(client: TestClient) -> Iterator[TestClient]:
    login_as(Role.MANAGER)
    yield client


def make_salle(**overrides: object) -> Salle:
    fields = {
        "id": 3,
        "name": "Salle Atlas",
        "type": SalleType.MEETING,
        "capacity": 8,
        "hourly_rate": Decimal("15.50"),
        "daily_rate": Decimal("100.00"),
        "equipment": [],
    } | overrides
    return Salle(**fields)


def set_equipment_in_db(db: MagicMock, items: list[Equipment]) -> None:
    db.scalars.return_value.all.return_value = items


# --- Access rules --------------------------------------------------------------


def test_reading_rooms_requires_login(client: TestClient) -> None:
    assert client.get(SALLES).status_code == 401


@pytest.mark.parametrize("role", [Role.CLIENT, Role.TRACKING_AGENT, Role.PAYMENT_AGENT])
def test_only_the_manager_can_change_rooms(client: TestClient, db: MagicMock, role: Role) -> None:
    login_as(role)
    db.get.return_value = make_salle()

    assert client.post(SALLES, json=VALID).status_code == 403
    assert client.put(f"{SALLES}/3", json=VALID).status_code == 403
    assert client.delete(f"{SALLES}/3").status_code == 403
    assert client.post(EQUIPMENT, json={"name": "Projecteur"}).status_code == 403
    assert client.delete(f"{EQUIPMENT}/1").status_code == 403
    db.commit.assert_not_called()


def test_a_client_can_list_rooms(client: TestClient, db: MagicMock) -> None:
    login_as(Role.CLIENT)
    db.scalars.return_value.all.return_value = [make_salle()]

    response = client.get(SALLES)

    assert response.status_code == 200
    assert response.json()[0]["name"] == "Salle Atlas"


# --- AC: create a room with capacity, type and equipment -----------------------


def test_create_room(manager: TestClient, db: MagicMock) -> None:
    projector = Equipment(id=2, name="Projecteur")
    set_equipment_in_db(db, [projector])

    response = manager.post(SALLES, json=VALID | {"equipment_ids": [2, 2]})

    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "name": "Salle Atlas",
        "type": "MEETING",
        "capacity": 8,
        "hourly_rate": "15.50",
        "daily_rate": "100",
        "photo_url": None,
        "equipment": [{"id": 2, "name": "Projecteur"}],
    }
    db.commit.assert_called_once()


def test_a_photo_link_is_refused(manager: TestClient, db: MagicMock) -> None:
    """Photos are uploaded as files (POST /salles/{id}/photo), never given as a link."""
    response = manager.post(SALLES, json=VALID | {"photo_url": "https://example.tn/a.jpg"})

    assert response.status_code == 422
    db.commit.assert_not_called()


def test_create_room_strips_the_name(manager: TestClient, db: MagicMock) -> None:
    set_equipment_in_db(db, [])
    response = manager.post(SALLES, json=VALID | {"name": "  Salle Atlas  "})
    assert response.json()["name"] == "Salle Atlas"


def test_create_room_with_taken_name_is_409(manager: TestClient, db: MagicMock) -> None:
    db.scalar.return_value = 9  # another room already has this name

    response = manager.post(SALLES, json=VALID)

    assert response.status_code == 409
    db.commit.assert_not_called()


def test_concurrent_duplicate_name_is_409(manager: TestClient, db: MagicMock) -> None:
    set_equipment_in_db(db, [])
    db.commit.side_effect = IntegrityError("INSERT", {}, Exception("Duplicate entry"))

    response = manager.post(SALLES, json=VALID)

    assert response.status_code == 409
    db.rollback.assert_called_once()


def test_create_room_with_unknown_equipment_is_404(manager: TestClient, db: MagicMock) -> None:
    set_equipment_in_db(db, [Equipment(id=2, name="Projecteur")])

    response = manager.post(SALLES, json=VALID | {"equipment_ids": [2, 5, 9]})

    assert response.status_code == 404
    assert response.json()["detail"] == "Équipement introuvable : 5, 9"
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    "field, value",
    [
        ("name", "   "),
        ("name", "x" * 101),
        ("type", "KITCHEN"),
        ("capacity", 0),
        ("capacity", 10_001),
        ("hourly_rate", "-1"),
        ("daily_rate", "1.234"),
        ("daily_rate", "100000000"),
        ("equipment_ids", ["abc"]),
    ],
)
def test_invalid_room_is_422(manager: TestClient, db: MagicMock, field: str, value: object) -> None:
    response = manager.post(SALLES, json=VALID | {field: value})

    assert response.status_code == 422
    db.commit.assert_not_called()


def test_missing_and_unknown_fields_are_422(manager: TestClient) -> None:
    body = {k: v for k, v in VALID.items() if k != "capacity"}
    assert manager.post(SALLES, json=body).status_code == 422
    assert manager.post(SALLES, json=VALID | {"id": 99}).status_code == 422


# --- AC: edit a room ------------------------------------------------------------


def test_update_room_replaces_every_field(manager: TestClient, db: MagicMock) -> None:
    salle = make_salle(equipment=[Equipment(id=2, name="Projecteur")])
    db.get.return_value = salle
    whiteboard = Equipment(id=4, name="Tableau blanc")
    set_equipment_in_db(db, [whiteboard])
    body = VALID | {
        "name": "Salle Carthage",
        "type": "TRAINING",
        "capacity": 20,
        "equipment_ids": [4],
    }

    response = manager.put(f"{SALLES}/3", json=body)

    assert response.status_code == 200
    assert response.json()["name"] == "Salle Carthage"
    assert salle.type is SalleType.TRAINING
    assert salle.capacity == 20
    assert salle.equipment == [whiteboard]
    db.commit.assert_called_once()


def test_update_room_can_keep_its_own_name(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = make_salle()
    set_equipment_in_db(db, [])

    response = manager.put(f"{SALLES}/3", json=VALID)

    assert response.status_code == 200
    # The uniqueness check excludes the room being edited.
    query = db.scalar.call_args.args[0]
    assert "salle.id != " in str(query)


def test_update_room_to_a_taken_name_is_409(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = make_salle()
    db.scalar.return_value = 9

    assert manager.put(f"{SALLES}/3", json=VALID).status_code == 409
    db.commit.assert_not_called()


def test_update_unknown_room_is_404(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    assert manager.put(f"{SALLES}/404", json=VALID).status_code == 404


def test_get_one_room(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = make_salle()
    response = manager.get(f"{SALLES}/3")
    assert response.status_code == 200
    assert response.json()["hourly_rate"] == "15.50"


def test_get_unknown_room_is_404(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    assert manager.get(f"{SALLES}/404").status_code == 404


# --- AC: delete a room ----------------------------------------------------------


def test_delete_room(manager: TestClient, db: MagicMock) -> None:
    salle = make_salle()
    db.get.return_value = salle

    response = manager.delete(f"{SALLES}/3")

    assert response.status_code == 204
    db.delete.assert_called_once_with(salle)
    db.commit.assert_called_once()


def test_delete_room_with_reservations_is_409(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = make_salle()
    db.commit.side_effect = IntegrityError("DELETE", {}, Exception("foreign key constraint fails"))

    response = manager.delete(f"{SALLES}/3")

    assert response.status_code == 409
    assert "réservations" in response.json()["detail"]
    db.rollback.assert_called_once()


def test_delete_unknown_room_is_404(manager: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    assert manager.delete(f"{SALLES}/404").status_code == 404
    db.delete.assert_not_called()
