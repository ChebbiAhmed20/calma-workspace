from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.reservations.models import BillingMode, Purpose, ReservationStatus
from app.rooms.schemas import SalleOut


class ReservationIn(BaseModel):
    """Body of POST /reservations (US 3.1 for themself, US 3.4 for a number of people)."""

    model_config = ConfigDict(extra="forbid")

    salle_id: int
    reservation_date: date
    start_time: time  # any minute: "09:07" is fine
    end_time: time
    purpose: Purpose
    # Upper bound only keeps the value inside MySQL's INT, like the room capacity.
    nb_people: Annotated[int, Field(ge=1, le=10_000)] = 1
    # US 3.5: other client accounts invited (user ids from GET /clients/recherche).
    participant_ids: Annotated[list[int], Field(max_length=100)] = []


class ReservationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    salle_id: int
    purpose: Purpose
    reservation_date: date
    start_time: time
    end_time: time
    nb_people: int
    billing_mode: BillingMode
    total_price: Decimal
    status: ReservationStatus


class PriceOut(BaseModel):
    """GET /reservations/prix (US 4.1): the exact price before confirming."""

    billing_mode: BillingMode
    total_price: Decimal
    minutes: int
    hourly_rate: Decimal
    daily_rate: Decimal
    hours_price: Decimal  # hours x hourly rate, shown when the daily rate is cheaper


class PersonOut(BaseModel):
    """A participant or organizer as other clients see them: no email, no phone."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    first_name: str
    last_name: str


class MyReservationOut(ReservationOut):
    """GET /reservations/mine: a booking the user organizes or takes part in."""

    salle_name: str
    is_organizer: bool
    organizer: PersonOut
    participants: list[PersonOut]


class DashboardReservationOut(BaseModel):
    """A reservation of the day as the manager sees it on the dashboard."""

    id: int
    salle_id: int
    purpose: Purpose
    start_time: time
    end_time: time
    nb_people: int
    status: ReservationStatus
    organizer: PersonOut


class DayLoadOut(BaseModel):
    date: date
    booked_minutes: int  # all rooms together


class DashboardOut(BaseModel):
    """GET /tableau-de-bord: the manager's view of a day and its week."""

    date: date
    opening_time: time
    closing_time: time
    reservations: list[DashboardReservationOut]
    week: list[DayLoadOut]  # Monday to Sunday of the day's week


class PlanningReservationOut(DashboardReservationOut):
    """A reservation on the tracking agent's day planning (read-only detail)."""

    participants: list[PersonOut]
    total_price: Decimal
    created_at: datetime


class PlanningRoomOut(SalleOut):
    occupied: bool  # has at least one reservation that day
    reservations: list[PlanningReservationOut]


class PlanningOut(BaseModel):
    """GET /planning/jour (US 4.4): every room of the day, occupied with its slots, or free."""

    date: date
    opening_time: time
    closing_time: time
    rooms: list[PlanningRoomOut]
