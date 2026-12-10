from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.database import DbSession
from app.payments import service
from app.payments.models import Payment
from app.payments.schemas import DeskReservationOut, PaymentIn, PaymentOut, ReceiptOut
from app.security import PaymentAgentUser

router = APIRouter(prefix="/paiements", tags=["payments"])

_401_403 = {401: {"description": "Not logged in"}, 403: {"description": "Payment agents only"}}


@router.get("/reservations", response_model=list[DeskReservationOut], responses=_401_403)
def desk_reservations(
    db: DbSession,
    _: PaymentAgentUser,
    day: Annotated[date | None, Query(alias="date")] = None,
    scope: service.Scope = "a-encaisser",
) -> list[DeskReservationOut]:
    """The day's bookings (today by default): still to collect, or already paid."""
    return [
        DeskReservationOut.model_validate(
            {
                "id": r.id,
                "salle_name": r.salle.name,
                "reservation_date": r.reservation_date,
                "start_time": r.start_time,
                "end_time": r.end_time,
                "purpose": r.purpose,
                "nb_people": r.nb_people,
                "billing_mode": r.billing_mode,
                "total_price": r.total_price,
                "hourly_rate": r.salle.hourly_rate,
                "status": r.status,
                "organizer": r.organizer.user,
                "payment": r.payment,
            },
            from_attributes=True,
        )
        for r in service.desk_reservations(db, day or date.today(), scope)
    ]


@router.post(
    "",
    response_model=PaymentOut,
    status_code=status.HTTP_201_CREATED,
    responses={
        **_401_403,
        404: {"description": "Reservation not found"},
        409: {"description": "Already paid, or cancelled"},
        422: {"description": "The amount is not the reservation's total"},
    },
)
def record_payment(data: PaymentIn, db: DbSession, agent: PaymentAgentUser) -> Payment:
    """US 4.2: record the payment of a PENDING reservation, which becomes CONFIRMED."""
    return service.record_payment(db, agent.id, data, datetime.now())


@router.post(
    "/{payment_id}/recu",
    response_model=ReceiptOut,
    status_code=status.HTTP_201_CREATED,
    responses={
        **_401_403,
        404: {"description": "Payment not found"},
        409: {"description": "Not paid"},
    },
)
def generate_receipt(payment_id: int, db: DbSession, _: PaymentAgentUser) -> ReceiptOut:
    """US 4.3: generate (or give back) the receipt of a payment, saved as a file."""
    return service.generate_receipt(db, payment_id)
