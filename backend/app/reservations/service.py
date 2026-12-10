"""US 3.1: a client books a room for themself.
US 3.2: refused if it overlaps another booking.
US 3.3: also refused if it leaves less than the cleaning buffer (BUFFER_MINUTES) with one.
US 3.4: refused if longer than MAX_DURATION_MINUTES or above the room's capacity.
US 3.5: a group booking links other client accounts, who are emailed and see it in their list;
the organizer can cancel it before it starts.
US 4.1: the price is computed here, shown before confirming and stored with the booking."""

from collections.abc import Sequence
from datetime import date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.auth.models import Client, User
from app.config import get_settings
from app.errors import ConflictError, ForbiddenError, InvalidInputError, NotFoundError
from app.mail import send_email
from app.reservations.models import BillingMode, Reservation, ReservationStatus
from app.reservations.schemas import ReservationIn
from app.rooms.models import Salle
from app.rooms.service import check_slot, get_salle, overlaps, reserved_slots


class SlotTakenError(ConflictError):
    def __init__(self) -> None:
        super().__init__("Cette salle est déjà réservée sur ce créneau.")


class CleaningGapError(ConflictError):
    def __init__(self, buffer: int) -> None:
        super().__init__(
            f"Il faut laisser {buffer} min de nettoyage entre deux réservations de cette salle."
        )


class OverCapacityError(InvalidInputError):
    def __init__(self, capacity: int) -> None:
        super().__init__(f"Cette salle accueille au maximum {capacity} personnes.")


class ParticipantNotFoundError(NotFoundError):
    def __init__(self) -> None:
        super().__init__("Participant introuvable.")


class ReservationNotFoundError(NotFoundError):
    def __init__(self) -> None:
        super().__init__("Réservation introuvable.")


# --- US 4.1: price ---------------------------------------------------------------------


def compute_price(salle: Salle, start: time, end: time) -> tuple[BillingMode, Decimal, Decimal]:
    """Activity diagram of US 4.1: past the day threshold the booking costs the daily rate,
    otherwise hours x hourly rate. The threshold is where the hours cost as much as a day,
    so the client never pays more than a day. A booking stays within opening hours, so it
    is always one day. Returns (billing mode, total, the hours x hourly rate amount)."""
    minutes = (end.hour * 60 + end.minute) - (start.hour * 60 + start.minute)
    by_hours = (salle.hourly_rate * minutes / 60).quantize(Decimal("0.01"), ROUND_HALF_UP)
    if salle.daily_rate < by_hours:
        return BillingMode.DAILY, salle.daily_rate, by_hours
    return BillingMode.HOURLY, by_hours, by_hours


def quote(db: Session, salle_id: int, day: date, start: time, end: time, now: datetime) -> Salle:
    """GET /reservations/prix: checks the slot like a booking does, then returns the room
    (404 if unknown) whose rates the price is computed from."""
    check_slot(day, start, end, now)
    return get_salle(db, salle_id)


# --- US 3.5: participants ------------------------------------------------------------


def _verified_clients(db: Session, *conditions: object) -> Sequence[Client]:
    """Client accounts with a verified email (staff and unconfirmed sign-ups never match)."""
    return (
        db.scalars(
            select(Client)
            .join(Client.user)
            .options(joinedload(Client.user))
            .where(User.email_verified_at.is_not(None), *conditions)
        )
        .unique()
        .all()
    )


def find_participant(db: Session, email: str, organizer_id: int) -> User:
    """GET /clients/recherche: the client to invite, by email. Your own email is not found."""
    found = _verified_clients(db, User.email == email, User.id != organizer_id)
    if not found:
        raise ParticipantNotFoundError()
    return found[0].user


def _load_participants(db: Session, organizer_id: int, data: ReservationIn) -> list[Client]:
    ids = data.participant_ids
    if not ids:
        return []
    if organizer_id in ids:
        raise InvalidInputError("Vous êtes l'organisateur : inutile de vous ajouter.")
    if len(set(ids)) != len(ids):
        raise InvalidInputError("Un participant est ajouté deux fois.")
    if 1 + len(ids) > data.nb_people:
        raise InvalidInputError(
            f"Avec {len(ids)} participant(s), la réservation compte au moins "
            f"{len(ids) + 1} personnes."
        )
    participants = list(_verified_clients(db, User.id.in_(ids)))
    if len(participants) != len(ids):
        raise ParticipantNotFoundError()
    return participants


# --- Booking ---------------------------------------------------------------------------


def create_reservation(
    db: Session, client_id: int, data: ReservationIn, now: datetime
) -> Reservation:
    # Order of the US 3.4 activity diagram: duration and capacity, then overlaps.
    check_slot(data.reservation_date, data.start_time, data.end_time, now)  # incl. max duration
    participants = _load_participants(db, client_id, data)
    # Locking the room makes a second booking of it wait for this one's commit, so two
    # simultaneous requests cannot both pass the overlap check. 404 for an unknown room.
    salle = get_salle(db, data.salle_id, lock=True)
    if data.nb_people > salle.capacity:
        db.rollback()  # release the room lock now
        raise OverCapacityError(salle.capacity)
    day, start, end = data.reservation_date, data.start_time, data.end_time
    others = [(s, e) for _, s, e in reserved_slots(db, [data.salle_id], day)]
    buffer = get_settings().buffer_minutes
    error: ConflictError | None = None
    if any(overlaps(start, end, s, e, 0) for s, e in others):
        error = SlotTakenError()
    elif any(overlaps(start, end, s, e, buffer) for s, e in others):
        error = CleaningGapError(buffer)  # the times do not overlap, the gap is too short
    if error:
        db.rollback()  # release the room lock now
        raise error
    billing_mode, total_price, _ = compute_price(salle, start, end)
    reservation = Reservation(
        client_id=client_id,
        salle_id=data.salle_id,
        salle=salle,
        purpose=data.purpose,
        reservation_date=data.reservation_date,
        start_time=data.start_time,
        end_time=data.end_time,
        nb_people=data.nb_people,
        billing_mode=billing_mode,
        total_price=total_price,  # US 4.1: recomputed here, never taken from the client
        # PENDING already blocks the slot; the payment (CW-18) confirms it.
        status=ReservationStatus.PENDING,
        participants=participants,
    )
    db.add(reservation)
    db.commit()  # the booking and its participants together
    return reservation


# --- US 3.5: my bookings, cancelling ----------------------------------------------------


def _involves(user_id: int):  # noqa: ANN202 (a SQLAlchemy condition)
    return (Reservation.client_id == user_id) | Reservation.participants.any(
        Client.user_id == user_id
    )


def my_reservations(
    db: Session, user_id: int, today: date | datetime, scope: str = "upcoming"
) -> Sequence[Reservation]:
    """Bookings the user organizes or takes part in.
    When given a datetime, upcoming/past also split today's bookings by their end time.
    A date keeps the legacy day-only behaviour for callers without a clock value."""
    if scope == "cancelled":
        when = [Reservation.status == ReservationStatus.CANCELLED]
    else:
        day = today.date() if isinstance(today, datetime) else today
        if isinstance(today, datetime):
            same_day = Reservation.reservation_date == day
            ends_after_now = Reservation.end_time > today.time()
            date_scope = (
                or_(Reservation.reservation_date > day, and_(same_day, ends_after_now))
                if scope == "upcoming"
                else or_(
                    Reservation.reservation_date < day,
                    and_(same_day, Reservation.end_time <= today.time()),
                )
            )
        else:
            date_scope = (
                Reservation.reservation_date >= day
                if scope == "upcoming"
                else Reservation.reservation_date < day
            )
        when = [
            Reservation.status != ReservationStatus.CANCELLED,
            date_scope,
        ]
    order = (Reservation.reservation_date, Reservation.start_time)
    if scope != "upcoming":
        order = tuple(c.desc() for c in order)
    return (
        db.scalars(
            select(Reservation)
            .options(
                joinedload(Reservation.salle),
                joinedload(Reservation.organizer).joinedload(Client.user),
                joinedload(Reservation.participants).joinedload(Client.user),
            )
            .where(_involves(user_id), *when)
            .order_by(*order)
        )
        .unique()
        .all()
    )


def cancel_reservation(
    db: Session, user_id: int, reservation_id: int, now: datetime
) -> Reservation:
    """Only the organizer, before the start. CANCELLED frees the slot (and its cleaning gap)."""
    reservation = db.get(Reservation, reservation_id)
    participant_ids = [p.user_id for p in reservation.participants] if reservation else []
    # A stranger gets 404 too, so they cannot learn that the booking exists.
    if reservation is None or user_id not in (reservation.client_id, *participant_ids):
        raise ReservationNotFoundError()
    if reservation.client_id != user_id:
        raise ForbiddenError("Seul l'organisateur peut annuler cette réservation.")
    if reservation.status == ReservationStatus.CANCELLED:
        raise ConflictError("Cette réservation est déjà annulée.")
    if reservation.status == ReservationStatus.CONFIRMED:  # paid: no refund online for now
        raise ConflictError(
            "Cette réservation est payée : adressez-vous à l'accueil pour l'annuler."
        )
    if datetime.combine(reservation.reservation_date, reservation.start_time) <= now:
        raise InvalidInputError(
            "Cette réservation a déjà commencé : elle ne peut plus être annulée."
        )
    reservation.status = ReservationStatus.CANCELLED
    db.commit()
    return reservation


# --- US 3.5: emails to participants -----------------------------------------------------

_DAYS = ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")
_MONTHS = (
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre",
)  # fmt: skip

Message = tuple[str, str, str]  # (to, subject, body)


def participant_messages(
    reservation: Reservation, organizer: User, cancelled: bool
) -> list[Message]:
    """Built during the request (the ORM session is still open); sent afterwards."""
    if not reservation.participants:
        return []
    d = reservation.reservation_date
    when = (
        f"{reservation.salle.name}, {_DAYS[d.weekday()]} {d.day} {_MONTHS[d.month - 1]} {d.year}, "
        f"{reservation.start_time:%H:%M} – {reservation.end_time:%H:%M}"
    )
    who = f"{organizer.first_name} {organizer.last_name}"
    if cancelled:
        subject = "Calma WorkSpace : réservation annulée"
        text = f"{who} a annulé la réservation à laquelle vous participiez : {when}."
    else:
        subject = "Calma WorkSpace : vous participez à une réservation"
        text = (
            f"{who} vous a ajouté à sa réservation : {when}.\n\n"
            "Retrouvez-la dans « Mes réservations » sur Calma WorkSpace."
        )
    return [
        (p.user.email, subject, f"Bonjour {p.user.first_name},\n\n{text}\n")
        for p in reservation.participants
    ]


def send_quietly(messages: list[Message]) -> None:
    """Background task: a failed email never undoes the booking or the cancellation."""
    for to, subject, body in messages:
        try:
            send_email(to, subject, body)
        except OSError:  # smtplib errors are OSErrors too
            # shortcut: failures are dropped silently; add logging if emails go missing.
            continue


# --- Manager dashboard --------------------------------------------------------------------


def day_reservations(db: Session, day: date) -> Sequence[Reservation]:
    """Every reservation on `day` that is not cancelled, by start time, with its organizer
    and participants (manager dashboard, tracking agent's planning)."""
    return (
        db.scalars(
            select(Reservation)
            .options(
                joinedload(Reservation.organizer).joinedload(Client.user),
                selectinload(Reservation.participants).joinedload(Client.user),
            )
            .where(
                Reservation.reservation_date == day,
                Reservation.status != ReservationStatus.CANCELLED,
            )
            .order_by(Reservation.start_time, Reservation.salle_id)
        )
        .unique()
        .all()
    )


def week_booked_minutes(db: Session, monday: date) -> list[int]:
    """Minutes booked, all rooms together, on each day from `monday` to Sunday."""
    rows = db.execute(
        select(Reservation.reservation_date, Reservation.start_time, Reservation.end_time).where(
            Reservation.reservation_date.between(monday, monday + timedelta(days=6)),
            Reservation.status != ReservationStatus.CANCELLED,
        )
    ).all()
    minutes = [0] * 7
    for day, start, end in rows:
        minutes[(day - monday).days] += (end.hour - start.hour) * 60 + end.minute - start.minute
    return minutes
