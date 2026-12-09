import enum
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Enum, ForeignKey, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.auth.models import User
from app.database import Base
from app.reservations.models import Reservation


class PaymentMethod(enum.StrEnum):
    ONLINE_CARD = "ONLINE_CARD"
    CASH = "CASH"
    TRANSFER = "TRANSFER"


class PaymentStatus(enum.StrEnum):
    PENDING = "PENDING"
    PAID = "PAID"
    REFUNDED = "REFUNDED"


class Payment(Base):
    """US 4.2: the payment of a reservation, recorded at the desk by a payment agent."""

    __tablename__ = "payment"

    id: Mapped[int] = mapped_column(primary_key=True)
    reservation_id: Mapped[int] = mapped_column(ForeignKey("reservation.id"), unique=True)
    recorded_by: Mapped[int] = mapped_column(ForeignKey("user.id"))
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    method: Mapped[PaymentMethod] = mapped_column(Enum(PaymentMethod), default=PaymentMethod.CASH)
    status: Mapped[PaymentStatus] = mapped_column(
        Enum(PaymentStatus), default=PaymentStatus.PENDING
    )
    paid_at: Mapped[datetime | None]
    receipt_number: Mapped[str | None] = mapped_column(String(30), unique=True)
    receipt_path: Mapped[str | None] = mapped_column(String(255))  # US 4.3, in receipts_dir
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    reservation: Mapped[Reservation] = relationship(back_populates="payment")
    agent: Mapped[User] = relationship()
