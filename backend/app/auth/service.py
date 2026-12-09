import secrets
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import Client, EmailVerification, Role, User
from app.auth.schemas import RegisterRequest
from app.errors import (
    ConflictError,
    DomainError,
    ForbiddenError,
    ServiceUnavailableError,
    TooManyRequestsError,
    UnauthorizedError,
)
from app.mail import send_email
from app.security import hash_password, verify_password

CODE_LIFETIME = timedelta(minutes=15)
MAX_ATTEMPTS = 5
RESEND_DELAY = timedelta(seconds=60)


class EmailTakenError(ConflictError):
    def __init__(self) -> None:
        super().__init__("Un compte existe déjà avec cet email.")


class InvalidCredentialsError(UnauthorizedError):
    def __init__(self) -> None:
        # Same message for unknown email and wrong password.
        super().__init__("Email ou mot de passe incorrect.")


class EmailNotVerifiedError(ForbiddenError):
    def __init__(self) -> None:
        super().__init__("Vérifiez votre adresse email avant de vous connecter.")


class EmailNotSentError(ServiceUnavailableError):
    def __init__(self) -> None:
        super().__init__("Impossible d'envoyer l'email de vérification. Réessayez plus tard.")


class InvalidCodeError(DomainError):
    pass


def _set_new_code(user: User, now: datetime) -> str:
    """Gives the user a fresh code (valid 15 min, 5 tries) and returns it in clear for the email."""
    code = f"{secrets.randbelow(1_000_000):06d}"
    if user.verification is None:
        user.verification = EmailVerification()
    user.verification.code_hash = hash_password(code)
    user.verification.expires_at = now + CODE_LIFETIME
    user.verification.sent_at = now
    user.verification.attempts = 0
    return code


def _send_code(db: Session, email: str, code: str) -> None:
    body = (
        "Bonjour,\n\n"
        f"Votre code de vérification Calma WorkSpace est : {code}\n\n"
        "Il expire dans 15 minutes. Si vous n'avez pas créé de compte, ignorez cet email.\n"
    )
    try:
        send_email(email, f"{code} est votre code Calma WorkSpace", body)
    except OSError as exc:  # smtplib errors are OSErrors too
        db.rollback()  # nothing is saved, so the visitor can simply try again
        raise EmailNotSentError() from exc


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:  # two concurrent sign-ups with the same email
        db.rollback()
        raise EmailTakenError() from exc


def register_client(db: Session, data: RegisterRequest) -> User:
    """US 1.1: public registration creates an unverified CLIENT and emails it a code."""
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
    code = _set_new_code(user, datetime.now())
    db.add(user)
    _send_code(db, email, code)
    _commit(db)
    return user


def verify_email(db: Session, email: str, code: str, now: datetime) -> User:
    """Marks the email verified when the code is right, unexpired and within 5 tries."""
    user = db.scalar(select(User).where(User.email == email.lower()))
    if user is not None and user.email_verified_at is not None:
        raise ConflictError("Cet email est déjà vérifié. Connectez-vous.")
    pending = user.verification if user is not None else None
    if user is None or pending is None:
        raise InvalidCodeError("Code incorrect.")
    if pending.attempts >= MAX_ATTEMPTS:
        raise TooManyRequestsError("Trop d'essais. Demandez un nouveau code.")
    if now > pending.expires_at:
        raise InvalidCodeError("Ce code a expiré. Demandez un nouveau code.")
    if not verify_password(code, pending.code_hash):
        pending.attempts += 1
        db.commit()
        raise InvalidCodeError("Code incorrect.")

    user.email_verified_at = now
    user.verification = None  # the code row is deleted
    db.commit()
    return user


def resend_code(db: Session, email: str, now: datetime) -> None:
    """Emails a new code. Silent for unknown or verified emails, so nobody can probe accounts."""
    user = db.scalar(select(User).where(User.email == email.lower()))
    if user is None or user.email_verified_at is not None:
        return
    if user.verification is not None and now - user.verification.sent_at < RESEND_DELAY:
        raise TooManyRequestsError("Attendez une minute avant de demander un nouveau code.")
    code = _set_new_code(user, now)
    _send_code(db, user.email, code)
    db.commit()


def authenticate(db: Session, email: str, password: str) -> User:
    """US 1.2: returns the user whose email and password match, once their email is verified."""
    user = db.scalar(select(User).where(User.email == email.lower()))
    if user is None or not verify_password(password, user.password_hash):
        raise InvalidCredentialsError()
    if user.email_verified_at is None:
        raise EmailNotVerifiedError()
    return user
