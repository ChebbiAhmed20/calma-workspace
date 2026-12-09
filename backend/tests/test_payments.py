"""CW-18 / US 4.2: the payment agent records a payment, which confirms the reservation.
Sequence diagram, alt block: valid payment -> created and reservation confirmed;
invalid -> "montant incorrect ou réservation déjà payée".

No database: the session is a mock (see conftest.py).
"""

from collections.abc import Iterator
from datetime import date, datetime, time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.auth.models import Client, Profil, Role, User
from app.errors import ConflictError, InvalidInputError
from app.main import app
from app.payments.models import Payment, PaymentMethod, PaymentStatus
from app.payments.schemas import PaymentIn
from app.payments.service import record_payment
from app.reservations.models import BillingMode, Purpose, Reservation, ReservationStatus
from app.reservations.service import ReservationNotFoundError, cancel_reservation
from app.rooms.models import Salle, SalleType
from app.security import get_current_user

URL = "/api/v1/paiements"
NOW = datetime(2030, 1, 10, 12, 58)
AGENT = 4
BODY = {"reservation_id": 121, "amount": "36.00", "method": "CASH"}


def reservation(**changes: object) -> Reservation:
    values: dict[str, object] = {
        "id": 121,
        "client_id": 5,
        "salle_id": 3,
        "purpose": Purpose.MEETING,
        "reservation_date": date(2030, 1, 10),
        "start_time": time(13, 0),
        "end_time": time(15, 0),
        "nb_people": 4,
        "billing_mode": BillingMode.HOURLY,
        "total_price": Decimal("36.00"),
        "status": ReservationStatus.PENDING,
        "payment": None,
    }
    r = Reservation(**{**values, **changes})
    r.salle = Salle(
        id=3,
        name="Kerkennah",
        type=SalleType.MEETING,
        capacity=8,
        hourly_rate=Decimal("18.00"),
        daily_rate=Decimal("120.00"),
    )
    user = User(id=5, first_name="Yasmine", last_name="Ben Salah", email="y@b.tn", role=Role.CLIENT)
    r.organizer = Client(user_id=5, profil=Profil.STUDENT, user=user)
    r.participants = []
    return r


@pytest.fixture
def booked(db: MagicMock) -> Reservation:
    r = reservation()
    db.get.return_value = r
    return r


# --- Service --------------------------------------------------------------------


def test_valid_payment_is_recorded_and_confirms_the_reservation(
    db: MagicMock, booked: Reservation
) -> None:
    payment = record_payment(db, AGENT, PaymentIn.model_validate(BODY), NOW)

    db.get.assert_called_once_with(Reservation, 121, with_for_update=True)
    db.add.assert_called_once_with(payment)
    db.commit.assert_called_once()
    assert payment.reservation_id == 121
    assert payment.recorded_by == AGENT
    assert payment.amount == Decimal("36.00")
    assert payment.method is PaymentMethod.CASH
    assert payment.status is PaymentStatus.PAID
    assert payment.paid_at == NOW
    assert booked.status is ReservationStatus.CONFIRMED


def test_unknown_reservation_is_refused(db: MagicMock) -> None:
    db.get.return_value = None
    with pytest.raises(ReservationNotFoundError):
        record_payment(db, AGENT, PaymentIn.model_validate(BODY), NOW)


@pytest.mark.parametrize(
    "changes, error, message",
    [
        ({"total_price": Decimal("36.50")}, InvalidInputError, "Montant incorrect.*36,50 DT"),
        ({"payment": Payment(id=1)}, ConflictError, "déjà payée"),
        ({"status": ReservationStatus.CONFIRMED}, ConflictError, "déjà payée"),
        ({"status": ReservationStatus.CANCELLED}, ConflictError, "annulée"),
    ],
)
def test_invalid_payment_is_refused(
    db: MagicMock, changes: dict[str, object], error: type[Exception], message: str
) -> None:
    r = reservation(**changes)
    db.get.return_value = r
    with pytest.raises(error, match=message):
        record_payment(db, AGENT, PaymentIn.model_validate(BODY), NOW)
    db.add.assert_not_called()
    db.rollback.assert_called_once()  # the row lock is released


def test_a_paid_reservation_cannot_be_cancelled_online(db: MagicMock) -> None:
    db.get.return_value = reservation(status=ReservationStatus.CONFIRMED)
    with pytest.raises(ConflictError, match="payée"):
        cancel_reservation(db, 5, 121, datetime(2030, 1, 9, 9, 0))
    db.commit.assert_not_called()


# --- Endpoints ----------------------------------------------------------------------


def as_role(client: TestClient, role: Role) -> TestClient:
    user = User(id=AGENT, first_name="Nadia", last_name="Ben Ali", email="n@calma.tn", role=role)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


@pytest.fixture
def as_agent(client: TestClient) -> Iterator[TestClient]:
    yield as_role(client, Role.PAYMENT_AGENT)


def test_post_returns_201_with_the_payment(as_agent: TestClient, booked: Reservation) -> None:
    response = as_agent.post(URL, json=BODY)

    assert response.status_code == 201
    body = response.json()
    assert body["amount"] == "36.00" and body["status"] == "PAID"
    assert body["receipt_number"] is None  # generated with the receipt (US 4.3)


@pytest.mark.parametrize(
    "body, status",
    [
        ({**BODY, "amount": "0"}, 422),
        ({**BODY, "amount": "36.001"}, 422),
        ({**BODY, "method": "CHEQUE"}, 422),
        ({**BODY, "amount": "35.00"}, 422),
    ],
)
def test_post_refuses_a_bad_body(
    as_agent: TestClient, booked: Reservation, body: dict[str, str], status: int
) -> None:
    assert as_agent.post(URL, json=body).status_code == status


def test_post_already_paid_is_409(as_agent: TestClient, db: MagicMock) -> None:
    db.get.return_value = reservation(status=ReservationStatus.CONFIRMED)
    response = as_agent.post(URL, json=BODY)
    assert response.status_code == 409
    assert response.json() == {"detail": "Cette réservation est déjà payée."}


def test_list_shows_the_day_to_collect(as_agent: TestClient, db: MagicMock) -> None:
    db.scalars.return_value.unique.return_value.all.return_value = [reservation()]

    response = as_agent.get(f"{URL}/reservations", params={"date": "2030-01-10"})

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": 121,
            "salle_name": "Kerkennah",
            "reservation_date": "2030-01-10",
            "start_time": "13:00:00",
            "end_time": "15:00:00",
            "purpose": "MEETING",
            "nb_people": 4,
            "billing_mode": "HOURLY",
            "total_price": "36.00",
            "hourly_rate": "18.00",
            "status": "PENDING",
            "organizer": {"id": 5, "first_name": "Yasmine", "last_name": "Ben Salah"},
            "payment": None,
        }
    ]
    sql = str(db.scalars.call_args.args[0].compile(compile_kwargs={"literal_binds": True}))
    assert "reservation.reservation_date = '2030-01-10'" in sql
    assert "reservation.status = 'PENDING'" in sql


def test_list_of_paid_ones_filters_on_the_payment(as_agent: TestClient, db: MagicMock) -> None:
    db.scalars.return_value.unique.return_value.all.return_value = []
    as_agent.get(f"{URL}/reservations", params={"date": "2030-01-10", "scope": "payees"})
    sql = str(db.scalars.call_args.args[0].compile(compile_kwargs={"literal_binds": True}))
    assert "EXISTS" in sql and "payment" in sql


def test_endpoints_require_login(client: TestClient) -> None:
    assert client.post(URL, json=BODY).status_code == 401
    assert client.get(f"{URL}/reservations").status_code == 401


@pytest.mark.parametrize("role", [Role.CLIENT, Role.MANAGER, Role.TRACKING_AGENT])
def test_endpoints_are_for_payment_agents_only(
    client: TestClient, db: MagicMock, role: Role
) -> None:
    c = as_role(client, role)
    assert c.post(URL, json=BODY).status_code == 403
    assert c.get(f"{URL}/reservations").status_code == 403
    db.add.assert_not_called()
