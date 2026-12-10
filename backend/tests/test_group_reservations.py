"""CW-16 / US 3.5: a client books for a group, linking other client accounts.

Participants are found by email (verified clients only), emailed when added, see the booking
in GET /reservations/mine, and are emailed again if the organizer cancels it.
No database: the session is a mock (see conftest.py).
"""

from collections.abc import Iterator
from datetime import date, datetime, time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import mysql

from app.auth.models import Client, Profil, Role, User
from app.errors import ConflictError, ForbiddenError, InvalidInputError
from app.main import app
from app.reservations.models import BillingMode, Purpose, Reservation, ReservationStatus
from app.reservations.schemas import ReservationIn
from app.reservations.service import (
    ParticipantNotFoundError,
    ReservationNotFoundError,
    cancel_reservation,
    create_reservation,
    find_participant,
    my_reservations,
)
from app.rooms.models import Salle, SalleType
from app.security import get_current_user

NOW = datetime(2030, 1, 9, 12, 0)
ORGANIZER = 5
BODY = {
    "salle_id": 3,
    "reservation_date": "2030-01-10",
    "start_time": "09:00",
    "end_time": "10:30",
    "purpose": "MEETING",
    "nb_people": 4,
    "participant_ids": [11, 12],
}


def person(id: int, first: str, email: str = "") -> Client:
    user = User(
        id=id,
        first_name=first,
        last_name="Test",
        email=email or f"{first.lower()}@calma.tn",
        role=Role.CLIENT,
        email_verified_at=datetime(2030, 1, 1),
    )
    client = Client(user_id=id, profil=Profil.STUDENT)
    client.user = user
    return client


SAMI, LINA = person(11, "Sami"), person(12, "Lina")
ATLAS = Salle(
    id=3,
    name="Salle Atlas",
    type=SalleType.MEETING,
    capacity=8,
    hourly_rate=Decimal("15.50"),
    daily_rate=Decimal("100.00"),
)


def found(db: MagicMock, *clients: Client) -> None:
    """What the verified-clients query returns."""
    db.scalars.return_value.unique.return_value.all.return_value = list(clients)


def sql(db: MagicMock) -> str:
    statement = db.scalars.call_args.args[0]
    return str(statement.compile(dialect=mysql.dialect(), compile_kwargs={"literal_binds": True}))


def booking(**changes: object) -> ReservationIn:
    return ReservationIn.model_validate({**BODY, **changes})


@pytest.fixture(autouse=True)
def room(db: MagicMock) -> None:
    db.get.return_value = ATLAS


# --- Finding a participant by email ----------------------------------------------------


def test_a_verified_client_is_found_by_email(db: MagicMock) -> None:
    found(db, SAMI)
    assert find_participant(db, "sami@calma.tn", ORGANIZER) is SAMI.user
    query = sql(db)
    assert "JOIN user ON user.id = client.user_id" in query
    assert "user.email_verified_at IS NOT NULL" in query  # unverified sign-ups never match
    assert "user.email = 'sami@calma.tn'" in query
    assert f"user.id != {ORGANIZER}" in query  # your own email is not a participant


def test_an_unknown_email_is_not_found(db: MagicMock) -> None:
    found(db)
    with pytest.raises(ParticipantNotFoundError, match="Participant introuvable"):
        find_participant(db, "nobody@calma.tn", ORGANIZER)


# --- Booking with participants ---------------------------------------------------------


def test_participants_are_saved_with_the_booking(db: MagicMock) -> None:
    found(db, SAMI, LINA)
    reservation = create_reservation(db, ORGANIZER, booking(), NOW)
    assert reservation.participants == [SAMI, LINA]
    assert "user.id IN (11, 12)" in sql(db)
    db.commit.assert_called_once()


@pytest.mark.parametrize(
    "changes, message",
    [
        ({"participant_ids": [ORGANIZER]}, "Vous êtes l'organisateur"),
        ({"participant_ids": [11, 11]}, "ajouté deux fois"),
        ({"nb_people": 2}, "au moins 3 personnes"),  # organizer + 2 participants
    ],
)
def test_invalid_participants_are_refused(
    db: MagicMock, changes: dict[str, object], message: str
) -> None:
    with pytest.raises(InvalidInputError, match=message):
        create_reservation(db, ORGANIZER, booking(**changes), NOW)
    db.add.assert_not_called()


def test_an_unknown_or_unverified_participant_is_refused(db: MagicMock) -> None:
    found(db, SAMI)  # 12 is not a verified client
    with pytest.raises(ParticipantNotFoundError):
        create_reservation(db, ORGANIZER, booking(), NOW)
    db.add.assert_not_called()


def test_a_booking_without_participants_skips_the_lookup(db: MagicMock) -> None:
    reservation = create_reservation(db, ORGANIZER, booking(participant_ids=[]), NOW)
    assert reservation.participants == []
    db.scalars.assert_not_called()


# --- My bookings -----------------------------------------------------------------------


def reservation(**changes: object) -> Reservation:
    values: dict[str, object] = {
        "id": 7,
        "client_id": ORGANIZER,
        "salle_id": 3,
        "purpose": Purpose.MEETING,
        "reservation_date": date(2030, 1, 10),
        "start_time": time(9, 0),
        "end_time": time(10, 30),
        "nb_people": 4,
        "billing_mode": BillingMode.HOURLY,
        "total_price": Decimal("0"),
        "status": ReservationStatus.PENDING,
    }
    r = Reservation(**{**values, **changes})
    r.salle = ATLAS
    r.organizer = person(ORGANIZER, "Amira")
    r.participants = [SAMI, LINA]
    return r


def test_my_bookings_query(db: MagicMock) -> None:
    found(db)
    my_reservations(db, 11, date(2030, 1, 9))
    query = sql(db)
    assert "reservation.client_id = 11 OR (EXISTS" in query  # organizer or participant
    assert "reservation_participant.client_id" in query
    assert "reservation.status != 'CANCELLED'" in query
    assert "reservation.reservation_date >= '2030-01-09'" in query
    assert "ORDER BY reservation.reservation_date, reservation.start_time" in query


def test_past_bookings_query(db: MagicMock) -> None:
    found(db)
    my_reservations(db, 11, date(2030, 1, 9), "past")
    query = sql(db)
    assert "reservation.status != 'CANCELLED'" in query
    assert "reservation.reservation_date < '2030-01-09'" in query
    assert "ORDER BY reservation.reservation_date DESC, reservation.start_time DESC" in query


def test_cancelled_bookings_query(db: MagicMock) -> None:
    found(db)
    my_reservations(db, 11, date(2030, 1, 9), "cancelled")
    query = sql(db)
    assert "reservation.status = 'CANCELLED'" in query
    assert "reservation_date >=" not in query and "reservation_date <" not in query
    assert "ORDER BY reservation.reservation_date DESC" in query


# --- Cancelling ------------------------------------------------------------------------


def test_the_organizer_cancels_before_the_start(db: MagicMock) -> None:
    db.get.return_value = r = reservation()
    assert cancel_reservation(db, ORGANIZER, 7, NOW) is r
    assert r.status is ReservationStatus.CANCELLED  # no longer in BLOCKING_STATUSES
    db.commit.assert_called_once()


@pytest.mark.parametrize(
    "user_id, changes, error",
    [
        (11, {}, ForbiddenError),  # a participant
        (99, {}, ReservationNotFoundError),  # a stranger: 404, the booking stays hidden
        (ORGANIZER, {"status": ReservationStatus.CANCELLED}, ConflictError),
        (ORGANIZER, {"reservation_date": date(2030, 1, 9), "start_time": time(12, 0)}, None),
        (ORGANIZER, {"reservation_date": date(2030, 1, 9), "start_time": time(11, 0)}, None),
    ],
)
def test_cancelling_is_refused(
    db: MagicMock, user_id: int, changes: dict[str, object], error: type[Exception] | None
) -> None:
    db.get.return_value = reservation(**changes)
    with pytest.raises(error or InvalidInputError):  # None: already started (12:00 = now)
        cancel_reservation(db, user_id, 7, NOW)
    db.commit.assert_not_called()


def test_cancelling_an_unknown_booking_is_404(db: MagicMock) -> None:
    db.get.return_value = None
    with pytest.raises(ReservationNotFoundError, match="Réservation introuvable"):
        cancel_reservation(db, ORGANIZER, 7, NOW)


# --- Endpoints ---------------------------------------------------------------------------


def as_role(client: TestClient, role: Role, id: int = ORGANIZER) -> TestClient:
    user = User(id=id, email="amira@calma.tn", first_name="Amira", last_name="Ben Salah", role=role)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


@pytest.fixture
def organizer(client: TestClient) -> Iterator[TestClient]:
    yield as_role(client, Role.CLIENT)


def test_lookup_returns_the_name_only(organizer: TestClient, db: MagicMock) -> None:
    found(db, SAMI)
    response = organizer.get("/api/v1/clients/recherche", params={"email": "sami@calma.tn"})
    assert response.status_code == 200
    assert response.json() == {"id": 11, "first_name": "Sami", "last_name": "Test"}


def test_lookup_unknown_is_404(organizer: TestClient, db: MagicMock) -> None:
    found(db)
    response = organizer.get("/api/v1/clients/recherche", params={"email": "x@calma.tn"})
    assert response.status_code == 404
    assert response.json()["detail"] == "Participant introuvable."


def test_lookup_rejects_a_malformed_email(organizer: TestClient) -> None:
    assert organizer.get("/api/v1/clients/recherche", params={"email": "sami"}).status_code == 422


@pytest.mark.parametrize(
    "method, url",
    [
        ("GET", "/api/v1/clients/recherche?email=sami@calma.tn"),
        ("GET", "/api/v1/reservations/mine"),
        ("POST", "/api/v1/reservations/7/cancel"),
    ],
)
def test_endpoints_are_for_clients_only(client: TestClient, method: str, url: str) -> None:
    assert client.request(method, url).status_code == 401
    assert as_role(client, Role.MANAGER).request(method, url).status_code == 403


def test_participants_are_emailed_after_booking(
    organizer: TestClient, db: MagicMock, outbox: list[dict[str, str]]
) -> None:
    found(db, SAMI, LINA)
    response = organizer.post("/api/v1/reservations", json=BODY)

    assert response.status_code == 201
    assert [m["to"] for m in outbox] == ["sami@calma.tn", "lina@calma.tn"]  # not the organizer
    assert outbox[0]["subject"] == "Calma WorkSpace : vous participez à une réservation"
    assert "Bonjour Sami" in outbox[0]["body"]
    assert (
        "Amira Ben Salah vous a ajouté à sa réservation : "
        "Salle Atlas, jeudi 10 janvier 2030, 09:00 – 10:30." in outbox[0]["body"]
    )


def test_a_failed_email_keeps_the_booking(
    organizer: TestClient, db: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(to: str, subject: str, body: str) -> None:
        raise OSError("SMTP down")

    monkeypatch.setattr("app.reservations.service.send_email", broken)
    found(db, SAMI, LINA)
    assert organizer.post("/api/v1/reservations", json=BODY).status_code == 201
    db.commit.assert_called_once()


def test_unknown_participant_is_404(organizer: TestClient, db: MagicMock) -> None:
    found(db, SAMI)
    response = organizer.post("/api/v1/reservations", json=BODY)
    assert response.status_code == 404
    assert response.json()["detail"] == "Participant introuvable."


def test_mine_lists_bookings_with_the_role(client: TestClient, db: MagicMock) -> None:
    found(db, reservation())
    response = as_role(client, Role.CLIENT, id=11).get("/api/v1/reservations/mine")  # Sami
    assert response.status_code == 200
    [item] = response.json()
    assert item["salle_name"] == "Salle Atlas"
    assert item["is_organizer"] is False
    assert item["organizer"] == {"id": ORGANIZER, "first_name": "Amira", "last_name": "Test"}
    assert [p["first_name"] for p in item["participants"]] == ["Sami", "Lina"]
    assert "email" not in item["organizer"]


def test_mine_scope_must_be_known(client: TestClient, db: MagicMock) -> None:
    found(db)
    sami = as_role(client, Role.CLIENT, id=11)
    assert sami.get("/api/v1/reservations/mine", params={"scope": "cancelled"}).status_code == 200
    assert sami.get("/api/v1/reservations/mine", params={"scope": "tout"}).status_code == 422


def test_cancel_endpoint_emails_the_participants(
    organizer: TestClient, db: MagicMock, outbox: list[dict[str, str]]
) -> None:
    db.get.return_value = reservation(reservation_date=date(2099, 1, 10))
    response = organizer.post("/api/v1/reservations/7/cancel")
    assert response.status_code == 200
    assert response.json()["status"] == "CANCELLED"
    assert [m["to"] for m in outbox] == ["sami@calma.tn", "lina@calma.tn"]
    assert outbox[0]["subject"] == "Calma WorkSpace : réservation annulée"
    assert "Amira Ben Salah a annulé la réservation" in outbox[0]["body"]


@pytest.mark.parametrize("user_id, status_code", [(11, 403), (99, 404)])
def test_cancel_endpoint_errors(
    client: TestClient, db: MagicMock, user_id: int, status_code: int
) -> None:
    db.get.return_value = reservation(reservation_date=date(2099, 1, 10))
    response = as_role(client, Role.CLIENT, id=user_id).post("/api/v1/reservations/7/cancel")
    assert response.status_code == status_code
