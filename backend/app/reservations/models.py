import enum
from datetime import date, datetime, time
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Column, Enum, ForeignKey, Numeric, Table, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.auth.models import Client
from app.database import Base
from app.rooms.models import Salle

if TYPE_CHECKING:
    from app.payments.models import Payment


class Purpose(enum.StrEnum):
    PERSONAL_REVISION = "PERSONAL_REVISION"
    PERSONAL_TASK = "PERSONAL_TASK"
    MEETING = "MEETING"
    GROUP_TRAINING = "GROUP_TRAINING"


class BillingMode(enum.StrEnum):
    HOURLY = "HOURLY"
    DAILY = "DAILY"


class ReservationStatus(enum.StrEnum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"


# Reservations in these states keep the room busy.
BLOCKING_STATUSES = (ReservationStatus.PENDING, ReservationStatus.CONFIRMED)


# US 3.5: the accounts invited to a group booking (the organizer is reservation.client_id).
reservation_participant = Table(
    "reservation_participant",
    Base.metadata,
    Column("reservation_id", ForeignKey("reservation.id", ondelete="CASCADE"), primary_key=True),
    Column("client_id", ForeignKey("client.user_id"), primary_key=True),
)


class Reservation(Base):
    __tablename__ = "reservation"

    id: Mapped[int] = mapped_column(primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("client.user_id"))
    salle_id: Mapped[int] = mapped_column(ForeignKey("salle.id"))
    purpose: Mapped[Purpose] = mapped_column(Enum(Purpose))
    reservation_date: Mapped[date]
    start_time: Mapped[time]
    end_time: Mapped[time]
    nb_people: Mapped[int] = mapped_column(default=1)
    billing_mode: Mapped[BillingMode] = mapped_column(Enum(BillingMode), default=BillingMode.HOURLY)
    total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    status: Mapped[ReservationStatus] = mapped_column(
        Enum(ReservationStatus), default=ReservationStatus.PENDING
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    salle: Mapped[Salle] = relationship()
    organizer: Mapped[Client] = relationship()
    participants: Mapped[list[Client]] = relationship(secondary=reservation_participant)
    payment: Mapped["Payment | None"] = relationship(back_populates="reservation")  # US 4.2
