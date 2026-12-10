"""Database helper for the Playwright tests. Run from backend/ (reads backend/.env):

    python ../frontend/e2e/support.py create-manager e2e-manager@calma-e2e.tn   (password: $E2E_PASSWORD)
    python ../frontend/e2e/support.py create-client e2e-participant@calma-e2e.tn (verified, same password)
    python ../frontend/e2e/support.py add-reservation "E2E Salle" 2026-12-10 09:00 10:00
    python ../frontend/e2e/support.py cleanup

It only ever touches e2e data: emails "e2e-…@calma-e2e.tn", rooms and equipment named "E2E …".
It never runs schema.sql and never drops anything else.
"""

import os
import sys
from datetime import datetime

sys.path.insert(0, os.getcwd())  # backend/, so `app` and `seed` import

from sqlalchemy import text  # noqa: E402

from app.auth.models import Client, Profil, Role, User  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.rooms import photos  # noqa: E402
from app.security import hash_password  # noqa: E402
from seed import create_staff  # noqa: E402

USERS = "email LIKE 'e2e-%@calma-e2e.tn'"
ROOMS = "name LIKE 'E2E %'"


def create_manager(email: str) -> None:
    if not email.startswith("e2e-") or not email.endswith("@calma-e2e.tn"):
        sys.exit("refusing: not an e2e email")
    with SessionLocal() as db:
        create_staff(db, Role.MANAGER, email, "E2E", "Gérant", os.environ["E2E_PASSWORD"])


def create_client(email: str) -> None:
    """A verified client who never went through the sign-up page (a group participant)."""
    if not email.startswith("e2e-") or not email.endswith("@calma-e2e.tn"):
        sys.exit("refusing: not an e2e email")
    with SessionLocal() as db:
        user = User(
            first_name="E2E",
            last_name="Participant",
            email=email,
            password_hash=hash_password(os.environ["E2E_PASSWORD"]),
            role=Role.CLIENT,
            email_verified_at=datetime.now(),
        )
        db.add(user)
        db.flush()
        db.add(Client(user_id=user.id, profil=Profil.STUDENT))
        db.commit()


def add_reservation(room: str, day: str, start: str, end: str) -> None:
    if not room.startswith("E2E "):
        sys.exit("refusing: not an e2e room")
    with engine.begin() as c:
        client = c.execute(
            text(f"SELECT c.user_id FROM client c JOIN user u ON u.id = c.user_id WHERE u.{USERS}")
        ).scalar()
        if client is None:  # the e2e client is created by the UI; make a bare one otherwise
            c.execute(
                text(
                    "INSERT INTO user (first_name, last_name, email, password_hash, role) "
                    "VALUES ('E2E', 'Client', 'e2e-booker@calma-e2e.tn', 'x', 'CLIENT')"
                )
            )
            client = c.execute(text("SELECT LAST_INSERT_ID()")).scalar()
            c.execute(text("INSERT INTO client (user_id, profil) VALUES (:u, 'STUDENT')"), {"u": client})
        salle = c.execute(text("SELECT id FROM salle WHERE name = :n"), {"n": room}).scalar_one()
        c.execute(
            text(
                "INSERT INTO reservation (client_id, salle_id, purpose, reservation_date, "
                "start_time, end_time, status) VALUES (:c, :s, 'MEETING', :d, :a, :b, 'CONFIRMED')"
            ),
            {"c": client, "s": salle, "d": day, "a": start, "b": end},
        )


def cleanup() -> None:
    with engine.begin() as c:
        # The e2e rooms' uploaded photos go with them.
        for (url,) in c.execute(text(f"SELECT photo_url FROM salle WHERE {ROOMS}")):
            photos.delete(url)
        counts = [
            c.execute(
                text(
                    f"DELETE FROM reservation WHERE salle_id IN (SELECT id FROM salle WHERE {ROOMS}) "
                    f"OR client_id IN (SELECT id FROM user WHERE {USERS})"
                )
            ).rowcount,
            c.execute(text(f"DELETE FROM salle WHERE {ROOMS}")).rowcount,
            c.execute(text(f"DELETE FROM equipment WHERE {ROOMS}")).rowcount,
            c.execute(text(f"DELETE FROM user WHERE {USERS}")).rowcount,  # client rows cascade
        ]
    print("e2e cleanup: reservations=%d rooms=%d equipment=%d users=%d" % tuple(counts))


if __name__ == "__main__":
    command, *args = sys.argv[1:]
    {
        "create-manager": create_manager,
        "create-client": create_client,
        "add-reservation": add_reservation,
        "cleanup": cleanup,
    }[command](*args)
