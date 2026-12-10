"""CW-20 / US 4.4: the tracking agent sees the day's planning, to know which rooms are taken.
Sequence diagram: for each room, occupied with its slots, or free.

No database: the session is a mock (see conftest.py).
"""

from datetime import date, datetime, time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import mysql

from app.auth.models import Client, Role, User
from app.main import app
from app.reservations.models import BillingMode, Purpose, Reservation, ReservationStatus
from app.rooms.models import Salle, SalleType
from app.security import get_current_user

URL = "/api/v1/planning/jour"


def login_as(role: Role) -> None:
    user = User(id=8, email="suivi@calma.tn", first_name="Sami", last_name="T", role=role)
    app.dependency_overrides[get_current_user] = lambda: user


def person(user_id: int, first: str, last: str) -> Client:
    return Client(
        user_id=user_id,
        user=User(id=user_id, email=f"{user_id}@b.tn", first_name=first, last_name=last),
    )


def room(salle_id: int, name: str) -> Salle:
    return Salle(
        id=salle_id,
        name=name,
        type=SalleType.MEETING,
        capacity=8,
        hourly_rate=Decimal("18.00"),
        daily_rate=Decimal("120.00"),
        photo_url=None,
        equipment=[],
    )


@pytest.fixture
def day(db: MagicMock) -> None:
    booking = Reservation(
        id=11,
        salle_id=3,
        purpose=Purpose.MEETING,
        reservation_date=date(2030, 1, 9),
        start_time=time(13, 0),
        end_time=time(15, 0),
        nb_people=4,
        billing_mode=BillingMode.HOURLY,
        total_price=Decimal("36.00"),
        status=ReservationStatus.PENDING,
        created_at=datetime(2030, 1, 7, 18, 12),
        organizer=person(4, "Yasmine", "Ben Salah"),
        participants=[person(5, "Sami", "Gharbi")],
    )
    db.scalars.return_value.unique.return_value.all.return_value = [booking]
    db.scalars.return_value.all.return_value = [room(5, "Djerba"), room(3, "Kerkennah")]


def test_each_room_is_occupied_with_its_slots_or_free(
    client: TestClient, db: MagicMock, day: None
) -> None:
    login_as(Role.TRACKING_AGENT)

    response = client.get(URL, params={"date": "2030-01-09"})

    assert response.status_code == 200
    body = response.json()
    assert body["date"] == "2030-01-09"
    assert (body["opening_time"], body["closing_time"]) == ("08:00:00", "20:00:00")
    djerba, kerkennah = body["rooms"]
    assert (djerba["name"], djerba["occupied"], djerba["reservations"]) == ("Djerba", False, [])
    assert kerkennah["occupied"] is True
    assert kerkennah["reservations"] == [
        {
            "id": 11,
            "salle_id": 3,
            "purpose": "MEETING",
            "start_time": "13:00:00",
            "end_time": "15:00:00",
            "nb_people": 4,
            "status": "PENDING",
            "organizer": {"id": 4, "first_name": "Yasmine", "last_name": "Ben Salah"},
            "participants": [{"id": 5, "first_name": "Sami", "last_name": "Gharbi"}],
            "total_price": "36.00",
            "created_at": "2030-01-07T18:12:00",
        }
    ]
    assert "email" not in str(body)  # names only, never contact details
    sql = str(
        db.scalars.call_args_list[0]
        .args[0]
        .compile(dialect=mysql.dialect(), compile_kwargs={"literal_binds": True})
    )
    assert "reservation.reservation_date = '2030-01-09'" in sql
    assert "reservation.status != 'CANCELLED'" in sql


def test_date_must_be_a_date(client: TestClient) -> None:
    login_as(Role.TRACKING_AGENT)
    assert client.get(URL, params={"date": "demain"}).status_code == 422


def test_requires_login(client: TestClient) -> None:
    assert client.get(URL).status_code == 401


@pytest.mark.parametrize("role", [Role.CLIENT, Role.MANAGER, Role.PAYMENT_AGENT])
def test_is_for_the_tracking_agent_only(client: TestClient, role: Role) -> None:
    login_as(role)
    assert client.get(URL).status_code == 403
