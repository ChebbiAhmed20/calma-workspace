"""Manager dashboard (GET /tableau-de-bord): the day's reservations and the week's load.

No database: the session is a mock (see conftest.py).
"""

from datetime import date, time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import mysql

from app.auth.models import Client, Role, User
from app.main import app
from app.reservations.models import BillingMode, Purpose, Reservation, ReservationStatus
from app.reservations.service import week_booked_minutes
from app.security import get_current_user

URL = "/api/v1/tableau-de-bord"


def login_as(role: Role) -> None:
    user = User(id=7, email="x@calma.tn", first_name="A", last_name="B", role=role)
    app.dependency_overrides[get_current_user] = lambda: user


def reservation(start: time, end: time, status: ReservationStatus) -> Reservation:
    organizer = Client(
        user_id=4, user=User(id=4, email="y@calma.tn", first_name="Yasmine", last_name="Ben Salah")
    )
    return Reservation(
        id=11,
        salle_id=3,
        purpose=Purpose.MEETING,
        reservation_date=date(2030, 1, 9),
        start_time=start,
        end_time=end,
        nb_people=4,
        billing_mode=BillingMode.HOURLY,
        total_price=Decimal("36.00"),
        status=status,
        organizer=organizer,
    )


def test_manager_sees_the_day_and_its_week(client: TestClient, db: MagicMock) -> None:
    login_as(Role.MANAGER)
    db.scalars.return_value.unique.return_value.all.return_value = [
        reservation(time(13, 0), time(15, 0), ReservationStatus.PENDING)
    ]
    # Wednesday 2030-01-09: its week runs from Monday 7 to Sunday 13.
    db.execute.return_value.all.return_value = [
        (date(2030, 1, 7), time(9, 0), time(10, 30)),
        (date(2030, 1, 9), time(13, 0), time(15, 0)),
        (date(2030, 1, 9), time(8, 0), time(8, 45)),
    ]

    response = client.get(URL, params={"date": "2030-01-09"})

    assert response.status_code == 200
    body = response.json()
    assert body["date"] == "2030-01-09"
    assert (body["opening_time"], body["closing_time"]) == ("08:00:00", "20:00:00")
    assert body["reservations"] == [
        {
            "id": 11,
            "salle_id": 3,
            "purpose": "MEETING",
            "start_time": "13:00:00",
            "end_time": "15:00:00",
            "nb_people": 4,
            "status": "PENDING",
            "organizer": {"id": 4, "first_name": "Yasmine", "last_name": "Ben Salah"},
        }
    ]
    assert [d["date"] for d in body["week"]] == [f"2030-01-{d:02d}" for d in range(7, 14)]
    assert [d["booked_minutes"] for d in body["week"]] == [90, 0, 165, 0, 0, 0, 0]


def test_organizer_email_is_never_sent(client: TestClient, db: MagicMock) -> None:
    login_as(Role.MANAGER)
    db.scalars.return_value.unique.return_value.all.return_value = [
        reservation(time(9, 0), time(10, 0), ReservationStatus.CONFIRMED)
    ]
    db.execute.return_value.all.return_value = []
    assert "y@calma.tn" not in client.get(URL).text


def test_defaults_to_today(client: TestClient, db: MagicMock) -> None:
    login_as(Role.MANAGER)
    db.scalars.return_value.unique.return_value.all.return_value = []
    db.execute.return_value.all.return_value = []
    assert client.get(URL).json()["date"] == date.today().isoformat()


def test_cancelled_reservations_are_left_out(db: MagicMock) -> None:
    db.execute.return_value.all.return_value = []
    week_booked_minutes(db, date(2030, 1, 7))
    sql = str(db.execute.call_args[0][0].compile(dialect=mysql.dialect()))
    assert "reservation.status !=" in sql and "BETWEEN" in sql


def test_needs_a_valid_date(client: TestClient) -> None:
    login_as(Role.MANAGER)
    assert client.get(URL, params={"date": "demain"}).status_code == 422


@pytest.mark.parametrize("role", [Role.CLIENT, Role.TRACKING_AGENT, Role.PAYMENT_AGENT])
def test_manager_only(client: TestClient, role: Role) -> None:
    login_as(role)
    assert client.get(URL).status_code == 403


def test_requires_login(client: TestClient) -> None:
    assert client.get(URL).status_code == 401
