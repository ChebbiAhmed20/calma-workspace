from collections.abc import Sequence
from datetime import date, datetime, time
from typing import Annotated

from fastapi import APIRouter, Query, UploadFile, status

from app.config import get_settings
from app.database import DbSession
from app.rooms import photos, service
from app.rooms.models import Equipment, Salle, SalleType
from app.rooms.schemas import (
    BusySlotOut,
    DaySlotsOut,
    EquipmentIn,
    EquipmentOut,
    SalleIn,
    SalleOut,
)
from app.security import CurrentUser, ManagerUser

router = APIRouter()

_401_403 = {401: {"description": "Not logged in"}, 403: {"description": "Manager only"}}


# --- Rooms (read: any logged-in user, write: manager) -------------------------


@router.get("/salles", response_model=list[SalleOut], tags=["salles"])
def list_salles(db: DbSession, _: CurrentUser) -> Sequence[Salle]:
    return service.list_salles(db)


# Declared before /salles/{salle_id}, otherwise "available" would be read as an id.
@router.get(
    "/salles/available",
    response_model=list[SalleOut],
    tags=["salles"],
    responses={401: {"description": "Not logged in"}, 422: {"description": "Invalid time slot"}},
)
def search_available(
    day: Annotated[date, Query(alias="date")],
    start_time: time,
    end_time: time,
    nb_people: Annotated[int, Query(ge=1, le=10_000)],
    db: DbSession,
    _: CurrentUser,
    salle_type: Annotated[SalleType | None, Query(alias="type")] = None,
) -> list[Salle]:
    """US 2.2: rooms free for the whole slot (with the center's buffer) and big enough.
    `type` is optional: without it, every type is returned."""
    return service.search_available(
        db, day, start_time, end_time, nb_people, datetime.now(), salle_type
    )


@router.get(
    "/salles/creneaux",
    response_model=DaySlotsOut,
    tags=["salles"],
    responses={401: {"description": "Not logged in"}},
)
def day_slots(
    day: Annotated[date, Query(alias="date")], db: DbSession, _: CurrentUser
) -> DaySlotsOut:
    """Booked times of every room on a day (no names: only when rooms are taken)."""
    rules = get_settings()
    return DaySlotsOut(
        date=day,
        opening_time=rules.opening_time,
        closing_time=rules.closing_time,
        buffer_minutes=rules.buffer_minutes,
        busy=[
            BusySlotOut(salle_id=sid, start_time=s, end_time=e)
            for sid, s, e in service.day_slots(db, day)
        ],
    )


@router.get("/salles/{salle_id}", response_model=SalleOut, tags=["salles"])
def get_salle(salle_id: int, db: DbSession, _: CurrentUser) -> Salle:
    return service.get_salle(db, salle_id)


@router.post(
    "/salles",
    response_model=SalleOut,
    status_code=status.HTTP_201_CREATED,
    tags=["salles"],
    responses={
        **_401_403,
        404: {"description": "Unknown equipment"},
        409: {"description": "Name taken"},
    },
)
def create_salle(data: SalleIn, db: DbSession, _: ManagerUser) -> Salle:
    return service.create_salle(db, data)


@router.put(
    "/salles/{salle_id}",
    response_model=SalleOut,
    tags=["salles"],
    responses={
        **_401_403,
        404: {"description": "Room or equipment not found"},
        409: {"description": "Name taken"},
    },
)
def update_salle(salle_id: int, data: SalleIn, db: DbSession, _: ManagerUser) -> Salle:
    return service.update_salle(db, salle_id, data)


@router.delete(
    "/salles/{salle_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["salles"],
    responses={
        **_401_403,
        404: {"description": "Room not found"},
        409: {"description": "Room has reservations"},
    },
)
def delete_salle(salle_id: int, db: DbSession, _: ManagerUser) -> None:
    service.delete_salle(db, salle_id)


@router.post(
    "/salles/{salle_id}/photo",
    response_model=SalleOut,
    tags=["salles"],
    responses={
        **_401_403,
        404: {"description": "Room not found"},
        422: {"description": "Not a JPEG/PNG/WebP image, or over 5 MB"},
    },
)
async def upload_photo(salle_id: int, photo: UploadFile, db: DbSession, _: ManagerUser) -> Salle:
    """Replaces the room's photo (multipart field "photo")."""
    data = await photo.read(photos.MAX_BYTES + 1)  # one byte more is enough to say "too large"
    return service.set_photo(db, salle_id, data)


@router.delete(
    "/salles/{salle_id}/photo",
    response_model=SalleOut,
    tags=["salles"],
    responses={**_401_403, 404: {"description": "Room not found"}},
)
def delete_photo(salle_id: int, db: DbSession, _: ManagerUser) -> Salle:
    return service.remove_photo(db, salle_id)


# --- Equipment catalogue -------------------------------------------------------


@router.get("/equipment", response_model=list[EquipmentOut], tags=["equipment"])
def list_equipment(db: DbSession, _: CurrentUser) -> Sequence[Equipment]:
    return service.list_equipment(db)


@router.post(
    "/equipment",
    response_model=EquipmentOut,
    status_code=status.HTTP_201_CREATED,
    tags=["equipment"],
    responses={**_401_403, 409: {"description": "Name taken"}},
)
def create_equipment(data: EquipmentIn, db: DbSession, _: ManagerUser) -> Equipment:
    return service.create_equipment(db, data)


@router.delete(
    "/equipment/{equipment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["equipment"],
    responses={**_401_403, 404: {"description": "Equipment not found"}},
)
def delete_equipment(equipment_id: int, db: DbSession, _: ManagerUser) -> None:
    service.delete_equipment(db, equipment_id)
