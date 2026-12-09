"""CW-17 / US 4.1: the client sees the exact price before confirming.

Activity diagram: past the day threshold the price is the daily rate, otherwise hours x
hourly rate. The threshold is where the hours cost as much as a day (daily / hourly rate).
No database: the session is a mock (see conftest.py).
"""

from collections.abc import Iterator
from datetime import time
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.auth.models import Role, User
from app.main import app
from app.reservations.models import BillingMode
from app.reservations.service import compute_price
from app.rooms.models import Salle, SalleType
from app.security import get_current_user

URL = "/api/v1/reservations/prix"
QUERY = {
    "salle_id": 3,
    "reservation_date": "2030-01-10",
    "start_time": "14:00",
    "end_time": "16:30",
}


def room(hourly: str = "18.00", daily: str = "120.00") -> Salle:
    return Salle(
        id=3,
        name="Kerkennah",
        type=SalleType.MEETING,
        capacity=8,
        hourly_rate=Decimal(hourly),
        daily_rate=Decimal(daily),
    )


@pytest.mark.parametrize(
    "start, end, mode, total",
    [
        (time(14, 0), time(16, 30), BillingMode.HOURLY, "45.00"),  # 2 h 30 x 18
        (time(9, 7), time(9, 8), BillingMode.HOURLY, "0.30"),  # one minute
        (time(8, 0), time(14, 40), BillingMode.HOURLY, "120.00"),  # exactly a day: hourly
        (time(8, 0), time(14, 41), BillingMode.DAILY, "120.00"),  # one minute more: a day
        (time(8, 0), time(20, 0), BillingMode.DAILY, "120.00"),  # the whole day
    ],
)
def test_price_is_hours_or_the_day_whichever_is_lower(
    start: time, end: time, mode: BillingMode, total: str
) -> None:
    billing, price, _ = compute_price(room(), start, end)
    assert (billing, price) == (mode, Decimal(total))


def test_hours_amount_is_rounded_half_up_to_two_decimals() -> None:
    # 1 h 45 x 15.50 = 27.125
    _, price, by_hours = compute_price(room("15.50", "100.00"), time(9, 7), time(10, 52))
    assert price == by_hours == Decimal("27.13")


# --- Endpoint ----------------------------------------------------------------------


def as_role(client: TestClient, role: Role) -> TestClient:
    user = User(id=5, first_name="Amira", last_name="Mansour", email="a@b.tn", role=role)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


@pytest.fixture
def as_client(client: TestClient, db: MagicMock) -> Iterator[TestClient]:
    db.get.return_value = room()
    yield as_role(client, Role.CLIENT)


def test_endpoint_returns_the_exact_price(as_client: TestClient) -> None:
    response = as_client.get(URL, params=QUERY)

    assert response.status_code == 200
    assert response.json() == {
        "billing_mode": "HOURLY",
        "total_price": "45.00",
        "minutes": 150,
        "hourly_rate": "18.00",
        "daily_rate": "120.00",
        "hours_price": "45.00",
    }


def test_endpoint_daily_rate_shows_what_the_hours_would_cost(as_client: TestClient) -> None:
    body = as_client.get(URL, params={**QUERY, "start_time": "08:30", "end_time": "18:00"}).json()
    assert body["billing_mode"] == "DAILY"
    assert body["total_price"] == "120.00"
    assert body["hours_price"] == "171.00"  # 9 h 30 x 18


def test_endpoint_refuses_an_invalid_slot(as_client: TestClient) -> None:
    response = as_client.get(URL, params={**QUERY, "end_time": "13:00"})
    assert response.status_code == 422


def test_endpoint_unknown_room_is_404(as_client: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    assert as_client.get(URL, params=QUERY).status_code == 404


def test_endpoint_requires_login(client: TestClient) -> None:
    assert client.get(URL, params=QUERY).status_code == 401


@pytest.mark.parametrize("role", [Role.MANAGER, Role.PAYMENT_AGENT, Role.TRACKING_AGENT])
def test_endpoint_is_for_clients_only(client: TestClient, role: Role) -> None:
    assert as_role(client, role).get(URL, params=QUERY).status_code == 403
