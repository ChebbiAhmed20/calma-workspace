from datetime import date, datetime, time, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Query, status
from pydantic import EmailStr

from app.auth.models import User
from app.config import get_settings
from app.database import DbSession
from app.reservations import service
from app.reservations.models import Reservation
from app.reservations.schemas import (
    DashboardOut,
    DashboardReservationOut,
    DayLoadOut,
    MyReservationOut,
    PersonOut,
    PlanningOut,
    PlanningReservationOut,
    PlanningRoomOut,
    PriceOut,
    ReservationIn,
    ReservationOut,
)
from app.rooms.schemas import SalleOut
from app.rooms.service import list_salles
from app.security import ClientUser, ManagerUser, TrackingAgentUser

router = APIRouter()

_401_403 = {401: {"description": "Not logged in"}, 403: {"description": "Clients only"}}


@router.get(
    "/clients/recherche",
    response_model=PersonOut,
    tags=["reservations"],
    responses={**_401_403, 404: {"description": "No verified client with this email"}},
)
def find_participant(email: EmailStr, db: DbSession, user: ClientUser) -> User:
    """US 3.5: the client account to add to a group booking (name only, never the email)."""
    return service.find_participant(db, email, user.id)


@router.get(
    "/reservations/prix",
    response_model=PriceOut,
    tags=["reservations"],
    responses={
        **_401_403,
        404: {"description": "Room not found"},
        422: {"description": "Invalid slot"},
    },
)
def price(
    salle_id: int,
    reservation_date: date,
    start_time: time,
    end_time: time,
    db: DbSession,
    _: ClientUser,
) -> PriceOut:
    """US 4.1: the exact price of a slot, before confirming. The same calculation sets
    the price when the booking is created."""
    salle = service.quote(db, salle_id, reservation_date, start_time, end_time, datetime.now())
    mode, total, by_hours = service.compute_price(salle, start_time, end_time)
    return PriceOut(
        billing_mode=mode,
        total_price=total,
        minutes=(end_time.hour * 60 + end_time.minute) - (start_time.hour * 60 + start_time.minute),
        hourly_rate=salle.hourly_rate,
        daily_rate=salle.daily_rate,
        hours_price=by_hours,
    )


@router.post(
    "/reservations",
    response_model=ReservationOut,
    status_code=status.HTTP_201_CREATED,
    tags=["reservations"],
    responses={
        **_401_403,
        404: {"description": "Room or participant not found"},
        409: {"description": "Slot already booked, or too close to another (cleaning)"},
        422: {"description": "Invalid slot, too long, too many people, or invalid participants"},
    },
)
def create_reservation(
    data: ReservationIn, db: DbSession, user: ClientUser, background: BackgroundTasks
) -> Reservation:
    """US 3.1 / 3.5: book a room, alone or with participants (emailed after the response).
    The booking starts PENDING (payment confirms it)."""
    reservation = service.create_reservation(db, user.id, data, datetime.now())
    background.add_task(
        service.send_quietly, service.participant_messages(reservation, user, cancelled=False)
    )
    return reservation


@router.get(
    "/reservations/mine",
    response_model=list[MyReservationOut],
    tags=["reservations"],
    responses=_401_403,
)
def my_reservations(
    db: DbSession,
    user: ClientUser,
    scope: Literal["upcoming", "past", "cancelled"] = "upcoming",
) -> list[MyReservationOut]:
    """US 3.5: bookings you organize or take part in. `scope` picks the tab: upcoming
    (default, soonest first), past or cancelled (latest first)."""
    return [
        MyReservationOut.model_validate(
            {
                **ReservationOut.model_validate(r).model_dump(),
                "salle_name": r.salle.name,
                "is_organizer": r.client_id == user.id,
                "organizer": r.organizer.user,
                "participants": [p.user for p in r.participants],
            }
        )
        for r in service.my_reservations(db, user.id, datetime.now(), scope)
    ]


@router.post(
    "/reservations/{reservation_id}/cancel",
    response_model=ReservationOut,
    tags=["reservations"],
    responses={
        **_401_403,
        404: {"description": "Not found, or not one of yours"},
        409: {"description": "Already cancelled"},
        422: {"description": "Already started"},
    },
)
def cancel_reservation(
    reservation_id: int, db: DbSession, user: ClientUser, background: BackgroundTasks
) -> Reservation:
    """US 3.5: the organizer cancels before the start; participants are emailed."""
    reservation = service.cancel_reservation(db, user.id, reservation_id, datetime.now())
    background.add_task(
        service.send_quietly, service.participant_messages(reservation, user, cancelled=True)
    )
    return reservation


@router.get(
    "/tableau-de-bord",
    response_model=DashboardOut,
    tags=["reservations"],
    responses={401: {"description": "Not logged in"}, 403: {"description": "Manager only"}},
)
def dashboard(
    db: DbSession,
    _: ManagerUser,
    day: Annotated[date | None, Query(alias="date")] = None,
) -> DashboardOut:
    """The manager's dashboard: the day's reservations (today by default) with their
    organizer, and the minutes booked on each day of that week."""
    day = day or date.today()
    monday = day - timedelta(days=day.weekday())
    rules = get_settings()
    return DashboardOut(
        date=day,
        opening_time=rules.opening_time,
        closing_time=rules.closing_time,
        reservations=[
            DashboardReservationOut.model_validate(
                {**ReservationOut.model_validate(r).model_dump(), "organizer": r.organizer.user},
                from_attributes=True,
            )
            for r in service.day_reservations(db, day)
        ],
        week=[
            DayLoadOut(date=monday + timedelta(days=i), booked_minutes=m)
            for i, m in enumerate(service.week_booked_minutes(db, monday))
        ],
    )


@router.get(
    "/planning/jour",
    response_model=PlanningOut,
    tags=["reservations"],
    responses={401: {"description": "Not logged in"}, 403: {"description": "Tracking agent only"}},
)
def day_planning(
    db: DbSession,
    _: TrackingAgentUser,
    day: Annotated[date | None, Query(alias="date")] = None,
) -> PlanningOut:
    """US 4.4: the tracking agent's day (today by default). Each room is occupied, with its
    reservations, or free."""
    day = day or date.today()
    rules = get_settings()
    by_room: dict[int, list[PlanningReservationOut]] = {}
    for r in service.day_reservations(db, day):
        by_room.setdefault(r.salle_id, []).append(
            PlanningReservationOut.model_validate(
                {
                    **ReservationOut.model_validate(r).model_dump(),
                    "organizer": r.organizer.user,
                    "participants": [p.user for p in r.participants],
                    "created_at": r.created_at,
                },
                from_attributes=True,
            )
        )
    return PlanningOut(
        date=day,
        opening_time=rules.opening_time,
        closing_time=rules.closing_time,
        rooms=[
            PlanningRoomOut(
                **SalleOut.model_validate(s).model_dump(),
                occupied=s.id in by_room,
                reservations=by_room.get(s.id, []),
            )
            for s in list_salles(db)
        ],
    )
