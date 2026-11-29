from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import Client, Role, User
from app.auth.schemas import RegisterRequest
from app.errors import ConflictError
from app.security import hash_password


class EmailTakenError(ConflictError):
    def __init__(self) -> None:
        super().__init__("An account with this email already exists.")


def register_client(db: Session, data: RegisterRequest) -> User:
    """US 1.1: public registration always creates a CLIENT with the chosen profile."""
    email = data.email.lower()
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise EmailTakenError()

    user = User(
        first_name=data.first_name,
        last_name=data.last_name,
        email=email,
        password_hash=hash_password(data.password),
        phone=data.phone,
        role=Role.CLIENT,
    )
    user.client = Client(profil=data.profil)
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:  # two concurrent sign-ups with the same email
        db.rollback()
        raise EmailTakenError() from exc
    return user
