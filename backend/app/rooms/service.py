"""US 2.1: the manager keeps the room catalogue (rooms + equipment) up to date.
US 2.2: anyone logged in searches the rooms free for a date, a time slot and a group size."""

from collections.abc import Sequence
from datetime import date, datetime, time

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.errors import ConflictError, DomainError, InvalidInputError, NotFoundError
from app.reservations.models import BLOCKING_STATUSES, Reservation
from app.rooms import photos
from app.rooms.models import Equipment, Salle, SalleType
from app.rooms.schemas import EquipmentIn, SalleIn


class SalleNotFoundError(NotFoundError):
    def __init__(self) -> None:
        super().__init__("Salle introuvable.")


class SalleNameTakenError(ConflictError):
    def __init__(self) -> None:
        super().__init__("Une salle porte déjà ce nom.")


class SalleHasReservationsError(ConflictError):
    def __init__(self) -> None:
        super().__init__("Cette salle a des réservations et ne peut pas être supprimée.")


class EquipmentNotFoundError(NotFoundError):
    def __init__(self, ids: Sequence[int] = ()) -> None:
        detail = f" : {', '.join(map(str, ids))}" if ids else "."
        super().__init__(f"Équipement introuvable{detail}")


class EquipmentNameTakenError(ConflictError):
    def __init__(self) -> None:
        super().__init__("Cet équipement existe déjà.")


def _commit(db: Session, error: DomainError) -> None:
    """Commit, turning a constraint violation (unique name, reservation FK) into `error`."""
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise error from exc


# --- Rooms -------------------------------------------------------------------


def list_salles(db: Session) -> Sequence[Salle]:
    return db.scalars(select(Salle).order_by(Salle.name)).all()


def get_salle(db: Session, salle_id: int, lock: bool = False) -> Salle:
    """`lock`: SELECT ... FOR UPDATE, held until commit (serialises bookings of this room)."""
    salle = db.get(Salle, salle_id, with_for_update=lock)
    if salle is None:
        raise SalleNotFoundError()
    return salle


def _name_taken(db: Session, name: str, except_id: int | None = None) -> bool:
    # The column's collation (utf8mb4_unicode_ci) already ignores letter case.
    query = select(Salle.id).where(Salle.name == name)
    if except_id is not None:
        query = query.where(Salle.id != except_id)
    return db.scalar(query) is not None


def _load_equipment(db: Session, ids: list[int]) -> list[Equipment]:
    wanted = set(ids)
    found = list(db.scalars(select(Equipment).where(Equipment.id.in_(wanted))).all())
    missing = sorted(wanted - {e.id for e in found})
    if missing:
        raise EquipmentNotFoundError(missing)
    return found


def _apply(db: Session, salle: Salle, data: SalleIn) -> None:
    salle.name = data.name
    salle.type = data.type
    salle.capacity = data.capacity
    salle.hourly_rate = data.hourly_rate
    salle.daily_rate = data.daily_rate
    salle.equipment = _load_equipment(db, data.equipment_ids)


def create_salle(db: Session, data: SalleIn) -> Salle:
    if _name_taken(db, data.name):
        raise SalleNameTakenError()
    salle = Salle()
    _apply(db, salle, data)
    db.add(salle)
    _commit(db, SalleNameTakenError())  # a concurrent create with the same name
    return salle


def update_salle(db: Session, salle_id: int, data: SalleIn) -> Salle:
    salle = get_salle(db, salle_id)
    if _name_taken(db, data.name, except_id=salle_id):
        raise SalleNameTakenError()
    _apply(db, salle, data)
    _commit(db, SalleNameTakenError())
    return salle


def delete_salle(db: Session, salle_id: int) -> None:
    salle = get_salle(db, salle_id)
    photo = salle.photo_url
    db.delete(salle)
    # reservation.salle_id has no ON DELETE: MySQL refuses while reservations exist.
    _commit(db, SalleHasReservationsError())
    photos.delete(photo)  # only once the room is really gone


def set_photo(db: Session, salle_id: int, data: bytes) -> Salle:
    """Replaces the room's photo with this image (checked: JPEG/PNG/WebP, 5 MB at most)."""
    salle = get_salle(db, salle_id)
    old, salle.photo_url = salle.photo_url, photos.save(data)
    try:
        db.commit()
    except Exception:
        db.rollback()
        photos.delete(salle.photo_url)  # no orphan file when the database refuses
        raise
    photos.delete(old)
    return salle


def remove_photo(db: Session, salle_id: int) -> Salle:
    salle = get_salle(db, salle_id)
    old, salle.photo_url = salle.photo_url, None
    db.commit()
    photos.delete(old)
    return salle


# --- US 2.2: availability search --------------------------------------------


def _minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def overlaps(start: time, end: time, other_start: time, other_end: time, buffer: int) -> bool:
    """True if [start, end) comes closer than `buffer` minutes to [other_start, other_end)."""
    return _minutes(other_start) < _minutes(end) + buffer and _minutes(
        other_end
    ) + buffer > _minutes(start)


def reserved_slots(db: Session, salle_ids: list[int], day: date) -> list[tuple[int, time, time]]:
    """(room id, start, end) of the PENDING/CONFIRMED reservations of these rooms on `day`."""
    rows = db.execute(
        select(Reservation.salle_id, Reservation.start_time, Reservation.end_time).where(
            Reservation.salle_id.in_(salle_ids),
            Reservation.reservation_date == day,
            Reservation.status.in_(BLOCKING_STATUSES),
        )
    ).all()
    return [(sid, s, e) for sid, s, e in rows]


def day_slots(db: Session, day: date) -> list[tuple[int, time, time]]:
    """(room id, start, end) of every PENDING/CONFIRMED reservation on `day`, by room and time."""
    rows = db.execute(
        select(Reservation.salle_id, Reservation.start_time, Reservation.end_time)
        .where(
            Reservation.reservation_date == day,
            Reservation.status.in_(BLOCKING_STATUSES),
        )
        .order_by(Reservation.salle_id, Reservation.start_time)
    ).all()
    return [(sid, s, e) for sid, s, e in rows]


def busy_salle_ids(
    db: Session, salle_ids: list[int], day: date, start: time, end: time
) -> set[int]:
    """Rooms among `salle_ids` with a reservation within the buffer of the slot.
    Same rule as the booking (US 3.2 / 3.3), so the search never offers a refused slot."""
    buffer = get_settings().buffer_minutes
    return {
        sid
        for sid, s, e in reserved_slots(db, salle_ids, day)
        if overlaps(start, end, s, e, buffer)
    }


def check_slot(day: date, start: time, end: time, now: datetime) -> None:
    rules = get_settings()
    if end <= start:
        raise InvalidInputError("L'heure de fin doit être après l'heure de début.")
    if start < rules.opening_time or end > rules.closing_time:
        raise InvalidInputError(
            f"Le centre est ouvert de {rules.opening_time:%H:%M} à {rules.closing_time:%H:%M}."
        )
    if _minutes(end) - _minutes(start) > rules.max_duration_minutes:
        raise InvalidInputError(
            f"Une réservation dure au maximum {rules.max_duration_minutes} minutes."
        )
    if datetime.combine(day, start) < now:
        raise InvalidInputError("Ce créneau est déjà passé.")


def search_available(
    db: Session,
    day: date,
    start: time,
    end: time,
    nb_people: int,
    now: datetime,
    salle_type: SalleType | None = None,
) -> list[Salle]:
    """Rooms big enough (and of `salle_type` if given) free on `day` from `start` to `end`,
    smallest room first."""
    check_slot(day, start, end, now)
    query = select(Salle).where(Salle.capacity >= nb_people)
    if salle_type is not None:
        query = query.where(Salle.type == salle_type)
    salles = db.scalars(query.order_by(Salle.capacity, Salle.name)).all()
    if not salles:
        return []
    taken = busy_salle_ids(db, [s.id for s in salles], day, start, end)
    return [s for s in salles if s.id not in taken]


# --- Equipment ---------------------------------------------------------------


def list_equipment(db: Session) -> Sequence[Equipment]:
    return db.scalars(select(Equipment).order_by(Equipment.name)).all()


def create_equipment(db: Session, data: EquipmentIn) -> Equipment:
    if db.scalar(select(Equipment.id).where(Equipment.name == data.name)) is not None:
        raise EquipmentNameTakenError()
    equipment = Equipment(name=data.name)
    db.add(equipment)
    _commit(db, EquipmentNameTakenError())
    return equipment


def delete_equipment(db: Session, equipment_id: int) -> None:
    equipment = db.get(Equipment, equipment_id)
    if equipment is None:
        raise EquipmentNotFoundError()
    db.delete(equipment)  # the database removes it from every room (ON DELETE CASCADE)
    db.commit()
