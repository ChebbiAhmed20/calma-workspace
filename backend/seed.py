"""Create a staff account (manager or agent). Clients sign up themselves on /register.

Usage (from backend/, venv active):
    python seed.py MANAGER manager@calma.tn
    python seed.py TRACKING_AGENT suivi@calma.tn --first-name Sami --last-name Trabelsi

The password is typed in the terminal (hidden) and never stored in plain text.
"""

import argparse
import getpass
import sys
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import Role, User
from app.security import hash_password

STAFF_ROLES = [r for r in Role if r is not Role.CLIENT]
MIN_PASSWORD = 8


def create_staff(
    db: Session, role: Role, email: str, first_name: str, last_name: str, password: str
) -> User | None:
    """Returns the new user, or None if the email is already used (nothing is changed)."""
    if role is Role.CLIENT:
        raise ValueError("Clients register themselves; use a staff role.")
    email = email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        return None
    user = User(
        first_name=first_name,
        last_name=last_name,
        email=email,
        password_hash=hash_password(password),
        phone=None,
        role=role,
        email_verified_at=datetime.now(),  # staff accounts are created by hand, already trusted
    )
    db.add(user)
    db.commit()
    return user


def main() -> int:
    parser = argparse.ArgumentParser(description="Create a Calma WorkSpace staff account.")
    parser.add_argument("role", choices=[r.value for r in STAFF_ROLES])
    parser.add_argument("email")
    parser.add_argument("--first-name", default="Calma")
    parser.add_argument("--last-name", default="Staff")
    args = parser.parse_args()

    password = getpass.getpass("Password: ")
    if len(password) < MIN_PASSWORD:
        print(f"Password must be at least {MIN_PASSWORD} characters.", file=sys.stderr)
        return 1
    if getpass.getpass("Confirm password: ") != password:
        print("Passwords do not match.", file=sys.stderr)
        return 1

    from app.database import SessionLocal  # imported here so tests never build a real engine

    with SessionLocal() as db:
        user = create_staff(
            db, Role(args.role), args.email, args.first_name, args.last_name, password
        )
    if user is None:
        print(f"{args.email} already exists; nothing changed.")
        return 0
    print(f"Created {user.role} {user.email} (id {user.id}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
