"""CW-19 / US 4.3: the payment agent generates and prints a receipt.
Sequence diagram: collect payment, reservation, client and room, generate the number and
the receipt, save the file, store the number and the path, return the receipt.

No database: the session is a mock (see conftest.py). Files go to a temporary folder.
"""

from collections.abc import Iterator
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.auth.models import Role, User
from app.config import get_settings
from app.errors import ConflictError
from app.main import app
from app.payments.models import Payment, PaymentMethod, PaymentStatus
from app.payments.service import PaymentNotFoundError, generate_receipt
from app.security import get_current_user
from tests.test_payments import reservation

URL = "/api/v1/paiements/1/recu"


@pytest.fixture(autouse=True)
def receipts_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    monkeypatch.setenv("RECEIPTS_DIR", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path
    get_settings.cache_clear()


def payment(**changes: object) -> Payment:
    values: dict[str, object] = {
        "id": 1,
        "reservation_id": 121,
        "recorded_by": 4,
        "amount": Decimal("36.00"),
        "method": PaymentMethod.CASH,
        "status": PaymentStatus.PAID,
        "paid_at": datetime(2030, 1, 10, 12, 58),
        "receipt_number": None,
        "receipt_path": None,
    }
    p = Payment(**{**values, **changes})
    p.reservation = reservation()
    p.agent = User(id=4, first_name="Nadia", last_name="Ben Ali", email="n@calma.tn")
    return p


@pytest.fixture
def paid(db: MagicMock) -> Payment:
    p = payment()
    db.get.return_value = p
    return p


def test_receipt_is_numbered_saved_and_recorded(
    db: MagicMock, paid: Payment, receipts_dir: Path
) -> None:
    receipt = generate_receipt(db, 1)

    assert receipt.receipt_number == "R-2030-000001"
    assert (receipt.client_name, receipt.salle_name) == ("Yasmine Ben Salah", "Kerkennah")
    assert (receipt.agent_name, receipt.minutes) == ("Nadia Ben Ali", 120)
    assert paid.receipt_number == "R-2030-000001"
    assert paid.receipt_path == "R-2030-000001.html"
    db.commit.assert_called_once()
    saved = (receipts_dir / "R-2030-000001.html").read_text(encoding="utf-8")
    assert "Yasmine Ben Salah" in saved
    assert "36,00 DT" in saved
    assert "18,00 DT × 2 h" in saved
    assert "Espèces" in saved


def test_asking_again_gives_back_the_same_receipt(db: MagicMock, receipts_dir: Path) -> None:
    db.get.return_value = payment(receipt_number="R-2030-000001", receipt_path="R-2030-000001.html")
    assert generate_receipt(db, 1).receipt_number == "R-2030-000001"
    db.commit.assert_not_called()  # nothing new to store
    assert (receipts_dir / "R-2030-000001.html").exists()  # the file is there again


def test_names_are_escaped_in_the_saved_file(
    db: MagicMock, paid: Payment, receipts_dir: Path
) -> None:
    paid.reservation.organizer.user.first_name = "<script>"
    generate_receipt(db, 1)
    saved = (receipts_dir / "R-2030-000001.html").read_text(encoding="utf-8")
    assert "<script>" not in saved and "&lt;script&gt;" in saved


def test_unknown_payment_is_refused(db: MagicMock) -> None:
    db.get.return_value = None
    with pytest.raises(PaymentNotFoundError):
        generate_receipt(db, 1)


def test_a_payment_not_collected_has_no_receipt(db: MagicMock) -> None:
    db.get.return_value = payment(status=PaymentStatus.PENDING, paid_at=None)
    with pytest.raises(ConflictError):
        generate_receipt(db, 1)


# --- Endpoint ----------------------------------------------------------------------


def as_role(client: TestClient, role: Role) -> TestClient:
    user = User(id=4, first_name="Nadia", last_name="Ben Ali", email="n@calma.tn", role=role)
    app.dependency_overrides[get_current_user] = lambda: user
    return client


def test_endpoint_returns_201_with_the_receipt(client: TestClient, paid: Payment) -> None:
    response = as_role(client, Role.PAYMENT_AGENT).post(URL)

    assert response.status_code == 201
    body = response.json()
    assert body["receipt_number"] == "R-2030-000001"
    assert body["amount"] == "36.00"
    assert body["paid_at"] == "2030-01-10T12:58:00"


def test_endpoint_unknown_payment_is_404(client: TestClient, db: MagicMock) -> None:
    db.get.return_value = None
    assert as_role(client, Role.PAYMENT_AGENT).post(URL).status_code == 404


def test_endpoint_requires_login(client: TestClient) -> None:
    assert client.post(URL).status_code == 401


@pytest.mark.parametrize("role", [Role.CLIENT, Role.MANAGER, Role.TRACKING_AGENT])
def test_endpoint_is_for_payment_agents_only(client: TestClient, role: Role) -> None:
    assert as_role(client, role).post(URL).status_code == 403
