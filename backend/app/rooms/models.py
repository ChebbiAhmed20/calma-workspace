import enum
from decimal import Decimal

from sqlalchemy import Column, Enum, ForeignKey, Numeric, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class SalleType(enum.StrEnum):
    INDIVIDUAL = "INDIVIDUAL"
    GROUP = "GROUP"
    MEETING = "MEETING"
    TRAINING = "TRAINING"


# Link table; the database deletes its rows when a room or an equipment item is deleted.
salle_equipment = Table(
    "salle_equipment",
    Base.metadata,
    Column("salle_id", ForeignKey("salle.id", ondelete="CASCADE"), primary_key=True),
    Column("equipment_id", ForeignKey("equipment.id", ondelete="CASCADE"), primary_key=True),
)


class Equipment(Base):
    __tablename__ = "equipment"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class Salle(Base):
    __tablename__ = "salle"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    type: Mapped[SalleType] = mapped_column(Enum(SalleType))
    capacity: Mapped[int]
    hourly_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    daily_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    # A link to the room's photo; None shows a placeholder in the app.
    photo_url: Mapped[str | None] = mapped_column(String(500))

    # selectin: one extra query loads the equipment of all listed rooms (no query per room).
    equipment: Mapped[list[Equipment]] = relationship(
        secondary=salle_equipment, lazy="selectin", order_by=Equipment.name
    )
