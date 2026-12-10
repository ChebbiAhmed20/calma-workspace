from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.payments.models import PaymentMethod, PaymentStatus
from app.reservations.models import BillingMode, Purpose, ReservationStatus
from app.reservations.schemas import PersonOut


class PaymentIn(BaseModel):
    """Body of POST /paiements (US 4.2): what the agent types at the desk."""

    model_config = ConfigDict(extra="forbid")

    reservation_id: int
    amount: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]
    method: PaymentMethod


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reservation_id: int
    amount: Decimal
    method: PaymentMethod
    status: PaymentStatus
    paid_at: datetime | None
    receipt_number: str | None


class DeskReservationOut(BaseModel):
    """A reservation as the payment agent sees it: what to collect, and how it was priced."""

    id: int
    salle_name: str
    reservation_date: date
    start_time: time
    end_time: time
    purpose: Purpose
    nb_people: int
    billing_mode: BillingMode
    total_price: Decimal
    hourly_rate: Decimal
    status: ReservationStatus
    organizer: PersonOut
    payment: PaymentOut | None


class ReceiptOut(BaseModel):
    """POST /paiements/{id}/recu (US 4.3): everything printed on the receipt."""

    receipt_number: str
    payment_id: int
    amount: Decimal
    method: PaymentMethod
    paid_at: datetime
    agent_name: str
    client_name: str
    reservation_id: int
    salle_name: str
    reservation_date: date
    start_time: time
    end_time: time
    purpose: Purpose
    nb_people: int
    billing_mode: BillingMode
    hourly_rate: Decimal
    minutes: int
