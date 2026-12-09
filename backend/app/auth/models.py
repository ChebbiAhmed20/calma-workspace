import enum
from datetime import datetime

from sqlalchemy import Enum, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Role(enum.StrEnum):
    MANAGER = "MANAGER"
    TRACKING_AGENT = "TRACKING_AGENT"
    PAYMENT_AGENT = "PAYMENT_AGENT"
    CLIENT = "CLIENT"


class Profil(enum.StrEnum):
    STUDENT = "STUDENT"
    SECONDARY_STUDENT = "SECONDARY_STUDENT"
    DEVELOPER = "DEVELOPER"
    ENTREPRENEUR = "ENTREPRENEUR"


class User(Base):
    __tablename__ = "user"

    id: Mapped[int] = mapped_column(primary_key=True)
    first_name: Mapped[str] = mapped_column(String(50))
    last_name: Mapped[str] = mapped_column(String(50))
    email: Mapped[str] = mapped_column(String(100), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(20))
    role: Mapped[Role] = mapped_column(Enum(Role))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    email_verified_at: Mapped[datetime | None] = mapped_column(default=None)

    client: Mapped["Client | None"] = relationship(back_populates="user")
    verification: Mapped["EmailVerification | None"] = relationship(cascade="all, delete-orphan")


class Client(Base):
    __tablename__ = "client"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("user.id", ondelete="CASCADE"), primary_key=True
    )
    profil: Mapped[Profil] = mapped_column(Enum(Profil))

    user: Mapped[User] = relationship(back_populates="client")


class EmailVerification(Base):
    """The pending 6-digit code of a user who has not verified their email yet."""

    __tablename__ = "email_verification"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("user.id", ondelete="CASCADE"), primary_key=True
    )
    code_hash: Mapped[str] = mapped_column(String(255))  # the code itself is never stored
    expires_at: Mapped[datetime]
    sent_at: Mapped[datetime]
    attempts: Mapped[int] = mapped_column(default=0)
