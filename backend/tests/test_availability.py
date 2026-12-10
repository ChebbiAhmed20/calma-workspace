"""CW-10 / US 2.2: a client searches the rooms available for a date, a slot and a group size.

Rules: capacity >= people · no PENDING/CONFIRMED reservation closer than 15 min ·
open 08:00-20:00 · at most 720 min (configurable) · not in the past · optional type.
No database: the session is a mock (see conftest.py).
"""

from datetime import date, datetime, time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.auth.models import Role, User
from app.config import get_settings
from app.errors import InvalidInputError
from app.main import app
from app.rooms.models import Salle, SalleType
from app.rooms.service import overlaps, search_available
from app.security import get_current_user

URL = "/api/v1/salles/available"
DAY = date(2030, 1, 10)
NOW = datetime(2030, 1, 9, 12, 0)


def t(hhmm: str) -> time:
    return time.fromisoformat(hhmm)


def salle(id: int, capacity: int, name: str = "") -> Salle:
    return Salle(
        id=id,
        name=name or f"Salle {id}",
        type=SalleType.GROUP,
        capacity=capacity,
        hourly_rate=Decimal("5.00"),
        daily_rate=Decimal("30.00"),
        equipment=[],
    )


def given(db: MagicMock, salles: list[Salle], reservations: list[tuple[int, str, str]]) -> None:
    db.scalars.return_value.all.return_value = salles
    db.execute.return_value.all.return_value = [(sid, t(s), t(e)) for sid, s, e in reservations]


def search(db: MagicMock, start: str, end: str, people: int = 1, day: date = DAY) -> list[int]:
    return [s.id for s in search_available(db, day, t(start), t(end), people, NOW)]


# --- Overlap with the 15-minute buffer (existing reservation 09:00-10:00) -----


@pytest.mark.parametrize(
    "start, end, busy",
    [
        ("09:00", "10:00", True),  # same slot
        ("09:30", "11:00", True),  # starts inside
        ("08:00", "09:30", True),  # ends inside
        ("08:00", "12:00", True),  # contains it
        ("09:15", "09:45", True),  # inside it
        ("10:00", "11:00", True),  # touching: no buffer left
        ("10:14", "11:00", True),  # 14 min gap
        ("10:15", "11:00", False),  # exactly 15 min gap
        ("08:00", "08:45", False),  # 15 min gap before
        ("08:00", "08:46", True),  # 14 min gap before
        ("14:00", "15:00", False),  # far away
    ],
)
def test_overlaps_keeps_a_15_minute_gap(start: str, end: str, busy: bool) -> None:
    assert overlaps(t(start), t(end), t("09:00"), t("10:00"), 15) is busy


# --- Search ---------------------------------------------------------------------


def test_free_rooms_are_returned_in_query_order(db: MagicMock) -> None:
    given(db, [salle(1, 4), salle(2, 10)], [])
    assert search(db, "09:00", "10:00") == [1, 2]


def test_a_reserved_room_is_hidden_only_when_the_slot_overlaps(db: MagicMock) -> None:
    given(db, [salle(1, 4), salle(2, 10)], [(1, "09:00", "10:00")])

    assert search(db, "09:30", "11:00") == [2]
    assert search(db, "10:15", "11:00") == [1, 2]


def test_no_room_matches_returns_an_empty_list(db: MagicMock) -> None:
    given(db, [salle(1, 4)], [(1, "08:00", "20:00")])
    assert search(db, "12:00", "13:00") == []


def test_no_room_big_enough_skips_the_reservation_query(db: MagicMock) -> None:
    given(db, [], [])
    assert search(db, "09:00", "10:00", people=50) == []
    db.execute.assert_not_called()


def test_queries_filter_capacity_day_and_blocking_statuses(db: MagicMock) -> None:
    given(db, [salle(1, 4)], [])

    search(db, "09:00", "10:00", people=3)

    rooms_sql = str(db.scalars.call_args.args[0])
    assert "salle.capacity >=" in rooms_sql
    assert "ORDER BY salle.capacity, salle.name" in rooms_sql
    resa = db.execute.call_args.args[0]
    resa_sql = str(resa)
    assert "reservation.reservation_date =" in resa_sql
    assert "reservation.status IN" in resa_sql
    params = resa.compile().params
    assert DAY in params.values()
    statuses = next(v for k, v in params.items() if k.startswith("status"))
    assert sorted(statuses) == ["CONFIRMED", "PENDING"]  # CANCELLED / COMPLETED never block


@pytest.mark.parametrize(
    "start, end, day, message",
    [
        ("10:00", "10:00", DAY, "après l'heure de début"),
        ("11:00", "10:00", DAY, "après l'heure de début"),
        ("07:30", "09:00", DAY, "ouvert de 08:00 à 20:00"),
        ("19:00", "20:30", DAY, "ouvert de 08:00 à 20:00"),
        ("09:00", "10:00", date(2030, 1, 8), "déjà passé"),
        ("11:00", "12:00", NOW.date(), "déjà passé"),
    ],
)
def test_invalid_slot_is_refused(
    db: MagicMock, start: str, end: str, day: date, message: str
) -> None:
    with pytest.raises(InvalidInputError, match=message):
        search(db, start, end, day=day)
    db.scalars.assert_not_called()


def test_a_full_opening_day_is_allowed(db: MagicMock) -> None:
    given(db, [salle(1, 4)], [])
    assert search(db, "08:00", "20:00") == [1]  # 720 min: daily bookings must fit (US 4.1)


def test_slot_longer_than_the_configured_max_is_refused(
    db: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "max_duration_minutes", 120)
    given(db, [salle(1, 4)], [])

    assert search(db, "09:00", "11:00") == [1]  # exactly the max
    with pytest.raises(InvalidInputError, match="au maximum 120 minutes"):
        search(db, "09:00", "11:15")


def test_type_filter_is_added_only_when_given(db: MagicMock) -> None:
    given(db, [salle(1, 4)], [])

    search_available(db, DAY, t("09:00"), t("10:00"), 1, NOW, SalleType.MEETING)
    with_type = db.scalars.call_args.args[0]
    assert "salle.type =" in str(with_type)
    assert SalleType.MEETING in with_type.compile().params.values()

    search(db, "09:00", "10:00")
    assert "salle.type" not in str(db.scalars.call_args.args[0]).split("WHERE")[1]


def test_later_today_is_allowed(db: MagicMock) -> None:
    given(db, [salle(1, 4)], [])
    assert search(db, "13:00", "14:00", day=NOW.date()) == [1]


# --- HTTP ----------------------------------------------------------------------


@pytest.fixture
def logged_in(client: TestClient) -> TestClient:
    user = User(id=5, email="c@calma.tn", first_name="A", last_name="B", role=Role.CLIENT)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


QUERY = {"date": "2030-01-10", "start_time": "09:00", "end_time": "10:00", "nb_people": 2}


def test_endpoint_returns_rooms(logged_in: TestClient, db: MagicMock) -> None:
    given(db, [salle(1, 4, "Salle Atlas")], [])

    response = logged_in.get(URL, params=QUERY)

    assert response.status_code == 200
    assert response.json()[0]["name"] == "Salle Atlas"
    assert response.json()[0]["hourly_rate"] == "5.00"


def test_endpoint_passes_the_type_filter(logged_in: TestClient, db: MagicMock) -> None:
    given(db, [], [])

    assert logged_in.get(URL, params=QUERY | {"type": "MEETING"}).status_code == 200
    assert "salle.type =" in str(db.scalars.call_args.args[0])


def test_endpoint_requires_login(client: TestClient) -> None:
    assert client.get(URL, params=QUERY).status_code == 401


def test_endpoint_rule_error_is_422_with_message(logged_in: TestClient) -> None:
    response = logged_in.get(URL, params=QUERY | {"start_time": "07:00"})

    assert response.status_code == 422
    assert response.json() == {"detail": "Le centre est ouvert de 08:00 à 20:00."}


@pytest.mark.parametrize(
    "bad",
    [
        {"nb_people": 0},
        {"nb_people": "abc"},
        {"date": "10/01/2030"},
        {"start_time": "9h"},
        {"type": "KITCHEN"},
    ],
)
def test_endpoint_malformed_query_is_422(logged_in: TestClient, bad: dict[str, object]) -> None:
    assert logged_in.get(URL, params=QUERY | bad).status_code == 422


def test_endpoint_missing_parameter_is_422(logged_in: TestClient) -> None:
    query = {k: v for k, v in QUERY.items() if k != "nb_people"}
    assert logged_in.get(URL, params=query).status_code == 422
