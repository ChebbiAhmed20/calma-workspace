"""CW-12 / US 3.1: a client books a room for themself (room, date, start, end).
CW-13 / US 3.2 + CW-14 / US 3.3: refused if it overlaps a PENDING/CONFIRMED booking,
the cleaning buffer included.
CW-15 / US 3.4: refused if longer than the max or above the room's capacity.

No database: the session is a mock (see conftest.py).
"""

from collections.abc import Iterator
from datetime import date, datetime, time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.auth.models import Role, User
from app.config import get_settings
from app.errors import InvalidInputError
from app.main import app
from app.reservations.models import BillingMode, Reservation, ReservationStatus
from app.reservations.schemas import ReservationIn
from app.reservations.service import (
    CleaningGapError,
    OverCapacityError,
    SlotTakenError,
    create_reservation,
)
from app.rooms.models import Salle, SalleType
from app.rooms.service import SalleNotFoundError
from app.security import get_current_user

URL = "/api/v1/reservations"
NOW = datetime(2030, 1, 9, 12, 0)
BODY = {
    "salle_id": 3,
    "reservation_date": "2030-01-10",
    "start_time": "09:07",
    "end_time": "10:52",
    "purpose": "PERSONAL_REVISION",
}


@pytest.fixture(autouse=True)
def room_3(db: MagicMock) -> Salle:
    """The booked room exists and holds 8 people."""
    salle = Salle(
        id=3,
        name="Salle Atlas",
        type=SalleType.MEETING,
        capacity=8,
        hourly_rate=Decimal("15.50"),
        daily_rate=Decimal("100.00"),
    )
    db.get.return_value = salle
    return salle


def booking(**changes: object) -> ReservationIn:
    return ReservationIn.model_validate({**BODY, **changes})


# --- Service --------------------------------------------------------------------


def test_any_minute_is_booked_as_pending_for_one_person(db: MagicMock) -> None:
    reservation = create_reservation(db, 5, booking(), NOW)

    db.add.assert_called_once_with(reservation)
    db.commit.assert_called_once()
    assert reservation.client_id == 5
    assert reservation.salle_id == 3
    assert reservation.reservation_date == date(2030, 1, 10)
    assert (reservation.start_time, reservation.end_time) == (time(9, 7), time(10, 52))
    assert reservation.nb_people == 1
    # US 4.1: 1 h 45 x 15.50 = 27.125, rounded half up, cheaper than the 100.00 day
    assert reservation.billing_mode is BillingMode.HOURLY
    assert reservation.total_price == Decimal("27.13")
    assert reservation.status is ReservationStatus.PENDING


@pytest.mark.parametrize(
    "changes, message",
    [
        ({"end_time": "09:00"}, "après l'heure de début"),
        ({"start_time": "07:59"}, "ouvert de 08:00 à 20:00"),
        ({"end_time": "20:01"}, "ouvert de 08:00 à 20:00"),
        (
            {"reservation_date": "2030-01-09", "start_time": "11:59", "end_time": "12:30"},
            "déjà passé",
        ),
    ],
)
def test_invalid_slot_is_refused_before_touching_the_database(
    db: MagicMock, changes: dict[str, str], message: str
) -> None:
    with pytest.raises(InvalidInputError, match=message):
        create_reservation(db, 5, booking(**changes), NOW)
    db.add.assert_not_called()


def test_slot_longer_than_the_max_is_refused(
    db: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_DURATION_MINUTES", "60")

    get_settings.cache_clear()
    try:
        with pytest.raises(InvalidInputError, match="au maximum 60 minutes"):
            create_reservation(db, 5, booking(), NOW)
    finally:
        get_settings.cache_clear()


def test_unknown_room_is_refused(db: MagicMock) -> None:
    db.get.return_value = None
    with pytest.raises(SalleNotFoundError):
        create_reservation(db, 5, booking(), NOW)
    db.add.assert_not_called()


# --- Capacity (CW-15) --------------------------------------------------------------


@pytest.mark.parametrize("people", [1, 7, 8])
def test_up_to_the_room_capacity_is_accepted(db: MagicMock, people: int) -> None:
    reservation = create_reservation(db, 5, booking(nb_people=people), NOW)
    assert reservation.nb_people == people
    db.commit.assert_called_once()


def test_above_the_room_capacity_is_refused(db: MagicMock) -> None:
    with pytest.raises(OverCapacityError, match="accueille au maximum 8 personnes"):
        create_reservation(db, 5, booking(nb_people=9), NOW)
    db.add.assert_not_called()
    db.rollback.assert_called_once()  # the room lock is released at once


def test_capacity_is_checked_before_overlaps(db: MagicMock) -> None:
    reserved(db, ("09:00", "11:00"))
    with pytest.raises(OverCapacityError):
        create_reservation(db, 5, booking(nb_people=9), NOW)
    db.execute.assert_not_called()


def test_people_default_to_one() -> None:
    assert booking().nb_people == 1


# --- Overlaps (CW-13) and cleaning buffer (CW-14) ------------------------------


@pytest.fixture
def buffer_15(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Pin the buffer: backend/.env may set another BUFFER_MINUTES."""
    monkeypatch.setenv("BUFFER_MINUTES", "15")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def reserved(db: MagicMock, *slots: tuple[str, str]) -> None:
    """Room 3 already has these PENDING/CONFIRMED bookings on the requested day."""
    db.execute.return_value.all.return_value = [
        (3, time.fromisoformat(s), time.fromisoformat(e)) for s, e in slots
    ]


@pytest.mark.usefixtures("buffer_15")
@pytest.mark.parametrize(
    "start, end",
    [
        ("10:00", "11:00"),  # same slot
        ("10:30", "11:30"),  # starts inside
        ("09:00", "10:30"),  # ends inside
        ("09:00", "12:00"),  # contains it
        ("10:15", "10:45"),  # inside it
    ],
)
def test_an_overlapping_booking_is_refused(db: MagicMock, start: str, end: str) -> None:
    reserved(db, ("10:00", "11:00"))
    with pytest.raises(SlotTakenError, match="déjà réservée sur ce créneau"):
        create_reservation(db, 5, booking(start_time=start, end_time=end), NOW)
    db.add.assert_not_called()
    db.commit.assert_not_called()
    db.rollback.assert_called_once()  # the room lock is released at once


@pytest.mark.usefixtures("buffer_15")
@pytest.mark.parametrize(
    "start, end",
    [
        ("11:00", "12:00"),  # right after: no cleaning time at all
        ("11:10", "12:00"),  # only 10 min of cleaning after 11:00
        ("09:00", "10:00"),  # right before
        ("09:00", "09:50"),  # only 10 min of cleaning before 10:00 (after this booking)
    ],
)
def test_a_booking_too_close_gets_the_cleaning_message(db: MagicMock, start: str, end: str) -> None:
    reserved(db, ("10:00", "11:00"))
    with pytest.raises(CleaningGapError) as refused:
        create_reservation(db, 5, booking(start_time=start, end_time=end), NOW)
    assert str(refused.value) == (
        "Il faut laisser 15 min de nettoyage entre deux réservations de cette salle."
    )
    db.add.assert_not_called()
    db.rollback.assert_called_once()


@pytest.mark.usefixtures("buffer_15")
def test_a_real_overlap_wins_over_the_cleaning_message(db: MagicMock) -> None:
    # Overlaps 10:00-11:00 and is also too close to 12:00-13:00.
    reserved(db, ("10:00", "11:00"), ("12:00", "13:00"))
    with pytest.raises(SlotTakenError):
        create_reservation(db, 5, booking(start_time="10:30", end_time="11:50"), NOW)


@pytest.mark.usefixtures("buffer_15")
@pytest.mark.parametrize("start, end", [("11:15", "12:00"), ("08:00", "09:45")])
def test_a_booking_15_minutes_away_is_accepted(db: MagicMock, start: str, end: str) -> None:
    reserved(db, ("10:00", "11:00"))
    create_reservation(db, 5, booking(start_time=start, end_time=end), NOW)
    db.commit.assert_called_once()


def test_the_buffer_comes_from_the_configuration(
    db: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("BUFFER_MINUTES", "5")
    get_settings.cache_clear()
    try:
        reserved(db, ("10:00", "11:00"))
        create_reservation(db, 5, booking(start_time="11:05", end_time="12:00"), NOW)
        db.commit.assert_called_once()
    finally:
        get_settings.cache_clear()


def test_a_zero_buffer_allows_back_to_back_bookings(
    db: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("BUFFER_MINUTES", "0")
    get_settings.cache_clear()
    try:
        reserved(db, ("10:00", "11:00"))
        create_reservation(db, 5, booking(start_time="11:00", end_time="12:00"), NOW)
        db.commit.assert_called_once()
        with pytest.raises(SlotTakenError):
            create_reservation(db, 5, booking(start_time="10:59", end_time="12:00"), NOW)
    finally:
        get_settings.cache_clear()


def test_only_blocking_bookings_of_this_room_and_day_are_checked(db: MagicMock) -> None:
    create_reservation(db, 5, booking(), NOW)
    sql = str(db.execute.call_args.args[0].compile(compile_kwargs={"literal_binds": True}))
    assert "reservation.salle_id IN (3)" in sql
    assert "reservation.reservation_date = '2030-01-10'" in sql
    assert "reservation.status IN ('PENDING', 'CONFIRMED')" in sql


def test_the_room_is_locked_before_the_overlap_check(db: MagicMock) -> None:
    create_reservation(db, 5, booking(), NOW)
    db.get.assert_called_once_with(Salle, 3, with_for_update=True)


# --- Endpoint -------------------------------------------------------------------


def as_role(client: TestClient, role: Role) -> TestClient:
    user = User(id=5, email="c@calma.tn", first_name="A", last_name="B", role=role)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


@pytest.fixture
def as_client(client: TestClient) -> Iterator[TestClient]:
    yield as_role(client, Role.CLIENT)


def test_endpoint_returns_201_with_the_booking(as_client: TestClient, db: MagicMock) -> None:
    response = as_client.post(URL, json=BODY)

    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "salle_id": 3,
        "purpose": "PERSONAL_REVISION",
        "reservation_date": "2030-01-10",
        "start_time": "09:07:00",
        "end_time": "10:52:00",
        "nb_people": 1,
        "billing_mode": "HOURLY",
        "total_price": "27.13",
        "status": "PENDING",
    }
    saved = db.add.call_args.args[0]
    assert isinstance(saved, Reservation) and saved.client_id == 5


def test_endpoint_requires_login(client: TestClient) -> None:
    assert client.post(URL, json=BODY).status_code == 401


@pytest.mark.parametrize("role", [Role.MANAGER, Role.PAYMENT_AGENT, Role.TRACKING_AGENT])
def test_endpoint_is_for_clients_only(client: TestClient, db: MagicMock, role: Role) -> None:
    assert as_role(client, role).post(URL, json=BODY).status_code == 403
    db.add.assert_not_called()


def test_endpoint_unknown_room_is_404(as_client: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    response = as_client.post(URL, json=BODY)
    assert response.status_code == 404
    assert response.json()["detail"] == "Salle introuvable."


@pytest.mark.usefixtures("buffer_15")
def test_endpoint_slot_taken_is_409_with_message(as_client: TestClient, db: MagicMock) -> None:
    reserved(db, ("10:00", "11:00"))
    response = as_client.post(URL, json=BODY)  # 09:07-10:52
    assert response.status_code == 409
    assert response.json()["detail"] == "Cette salle est déjà réservée sur ce créneau."


@pytest.mark.usefixtures("buffer_15")
def test_endpoint_cleaning_gap_is_409_with_message(as_client: TestClient, db: MagicMock) -> None:
    reserved(db, ("11:00", "12:00"))
    response = as_client.post(URL, json=BODY)  # 09:07-10:52: 8 min before 11:00
    assert response.status_code == 409
    assert response.json()["detail"] == (
        "Il faut laisser 15 min de nettoyage entre deux réservations de cette salle."
    )


def test_endpoint_over_capacity_is_422_with_message(as_client: TestClient, db: MagicMock) -> None:
    response = as_client.post(URL, json={**BODY, "nb_people": 9})
    assert response.status_code == 422
    assert response.json()["detail"] == "Cette salle accueille au maximum 8 personnes."
    db.add.assert_not_called()


def test_endpoint_rule_error_is_422_with_message(as_client: TestClient) -> None:
    response = as_client.post(URL, json={**BODY, "start_time": "07:00"})
    assert response.status_code == 422
    assert "ouvert" in response.json()["detail"]


@pytest.mark.parametrize(
    "bad",
    [
        {"purpose": "PARTY"},
        {"start_time": "9h"},
        {"reservation_date": "demain"},
        {"nb_people": 0},
        {"nb_people": 10_001},
    ],
)
def test_endpoint_malformed_body_is_422(as_client: TestClient, bad: dict[str, object]) -> None:
    assert as_client.post(URL, json={**BODY, **bad}).status_code == 422
