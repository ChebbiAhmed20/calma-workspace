from datetime import date, time
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.rooms.models import SalleType

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
# Matches DECIMAL(10,2) in schema.sql; sent back as a string ("12.50") so no rounding errors.
Money = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]


class EquipmentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name


class EquipmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class SalleIn(BaseModel):
    """Body of POST and PUT /salles (PUT replaces every field)."""

    model_config = ConfigDict(extra="forbid")

    name: Name
    type: SalleType
    # Upper bound only keeps the value inside MySQL's INT; real rooms are far smaller.
    capacity: Annotated[int, Field(ge=1, le=10_000)]
    hourly_rate: Money
    daily_rate: Money
    equipment_ids: list[int] = []
    # The photo is uploaded on its own: POST /salles/{id}/photo.


class SalleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: SalleType
    capacity: int
    hourly_rate: Decimal
    daily_rate: Decimal
    photo_url: str | None  # address of the uploaded photo, served by the backend
    equipment: list[EquipmentOut]


class BusySlotOut(BaseModel):
    salle_id: int
    start_time: time
    end_time: time


class DaySlotsOut(BaseModel):
    """What is booked on a day, so the app can show when each room is free."""

    date: date
    opening_time: time
    closing_time: time
    buffer_minutes: int
    busy: list[BusySlotOut]
