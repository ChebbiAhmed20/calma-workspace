"""Redesign: the app shows when each room is free on a day (GET /salles/creneaux).

Only times are returned, never who booked. Same blocking statuses as the booking rules.
No database: the session is a mock (see conftest.py).
"""

from datetime import date, time
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import mysql

from app.auth.models import Role, User
from app.config import get_settings
from app.main import app
from app.rooms.service import day_slots
from app.security import get_current_user

URL = "/api/v1/salles/creneaux"


@pytest.fixture
def logged_in(client: TestClient) -> TestClient:
    user = User(id=7, email="x@calma.tn", first_name="A", last_name="B", role=Role.CLIENT)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


@pytest.fixture
def buffer_15(monkeypatch: pytest.MonkeyPatch):  # noqa: ANN201
    monkeypatch.setenv("BUFFER_MINUTES", "15")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_requires_login(client: TestClient) -> None:
    assert client.get(URL, params={"date": "2030-01-10"}).status_code == 401


def test_needs_a_valid_date(logged_in: TestClient) -> None:
    assert logged_in.get(URL).status_code == 422
    assert logged_in.get(URL, params={"date": "demain"}).status_code == 422


def test_returns_busy_times_and_the_day_rules(
    logged_in: TestClient, db: MagicMock, buffer_15: None
) -> None:
    db.execute.return_value.all.return_value = [
        (3, time(8, 0), time(11, 0)),
        (5, time(14, 0), time(16, 0)),
    ]

    response = logged_in.get(URL, params={"date": "2030-01-10"})

    assert response.status_code == 200
    assert response.json() == {
        "date": "2030-01-10",
        "opening_time": "08:00:00",
        "closing_time": "20:00:00",
        "buffer_minutes": 15,
        "busy": [
            {"salle_id": 3, "start_time": "08:00:00", "end_time": "11:00:00"},
            {"salle_id": 5, "start_time": "14:00:00", "end_time": "16:00:00"},
        ],
    }


def test_query_keeps_only_blocking_bookings_of_that_day(db: MagicMock) -> None:
    db.execute.return_value.all.return_value = []

    assert day_slots(db, date(2030, 1, 10)) == []

    statement = db.execute.call_args.args[0]
    query = str(statement.compile(dialect=mysql.dialect(), compile_kwargs={"literal_binds": True}))
    assert "reservation.reservation_date = '2030-01-10'" in query
    assert "reservation.status IN ('PENDING', 'CONFIRMED')" in query
    assert "client_id" not in query.split("FROM")[0]  # never who booked
