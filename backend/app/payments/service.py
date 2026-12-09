"""US 4.2: the payment agent records a reservation's payment at the desk, which confirms it.
Sequence diagram: load the reservation (total, status), check it has no payment, then either
create the payment and confirm the reservation, or refuse (wrong amount, already paid)."""

from collections.abc import Sequence
from datetime import date, datetime
from html import escape
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.auth.models import Client
from app.config import get_settings
from app.errors import ConflictError, InvalidInputError, NotFoundError
from app.payments.models import Payment, PaymentStatus
from app.payments.schemas import PaymentIn, ReceiptOut
from app.reservations.models import Reservation, ReservationStatus
from app.reservations.service import ReservationNotFoundError

Scope = Literal["a-encaisser", "payees"]


def desk_reservations(db: Session, day: date, scope: Scope) -> Sequence[Reservation]:
    """The day's bookings still to collect (PENDING), or those already paid."""
    paid = scope == "payees"
    return (
        db.scalars(
            select(Reservation)
            .options(
                joinedload(Reservation.salle),
                joinedload(Reservation.organizer).joinedload(Client.user),
                joinedload(Reservation.payment),
            )
            .where(
                Reservation.reservation_date == day,
                Reservation.payment.has()
                if paid
                else Reservation.status == ReservationStatus.PENDING,
            )
            .order_by(Reservation.start_time, Reservation.salle_id)
        )
        .unique()
        .all()
    )


def record_payment(db: Session, agent_id: int, data: PaymentIn, now: datetime) -> Payment:
    # Locking the reservation makes a second payment of it wait, then see the first one.
    reservation = db.get(Reservation, data.reservation_id, with_for_update=True)
    if reservation is None:
        raise ReservationNotFoundError()
    error: Exception | None = None
    if reservation.payment is not None or reservation.status == ReservationStatus.CONFIRMED:
        error = ConflictError("Cette réservation est déjà payée.")
    elif reservation.status != ReservationStatus.PENDING:
        error = ConflictError("Cette réservation est annulée : elle ne peut pas être payée.")
    elif data.amount != reservation.total_price:
        total = f"{reservation.total_price:.2f}".replace(".", ",")
        error = InvalidInputError(f"Montant incorrect : cette réservation coûte {total} DT.")
    if error:
        db.rollback()  # release the lock
        raise error
    payment = Payment(
        reservation_id=reservation.id,
        reservation=reservation,
        recorded_by=agent_id,
        amount=data.amount,
        method=data.method,
        status=PaymentStatus.PAID,
        paid_at=now,
    )
    reservation.status = ReservationStatus.CONFIRMED  # the payment validates the booking
    db.add(payment)
    db.commit()  # the payment and the confirmation together
    return payment


# --- US 4.3: receipt -----------------------------------------------------------------

_METHODS = {"CASH": "Espèces", "ONLINE_CARD": "Carte", "TRANSFER": "Virement"}
_PURPOSES = {
    "PERSONAL_REVISION": "Révision personnelle",
    "PERSONAL_TASK": "Travail personnel",
    "MEETING": "Réunion",
    "GROUP_TRAINING": "Formation de groupe",
}


class PaymentNotFoundError(NotFoundError):
    def __init__(self) -> None:
        super().__init__("Paiement introuvable.")


def _money(value: object) -> str:
    return f"{value:.2f}".replace(".", ",") + " DT"


def _receipt(payment: Payment) -> ReceiptOut:
    r = payment.reservation
    start, end = r.start_time, r.end_time
    return ReceiptOut(
        receipt_number=payment.receipt_number or "",
        payment_id=payment.id,
        amount=payment.amount,
        method=payment.method,
        paid_at=payment.paid_at,
        agent_name=f"{payment.agent.first_name} {payment.agent.last_name}",
        client_name=f"{r.organizer.user.first_name} {r.organizer.user.last_name}",
        reservation_id=r.id,
        salle_name=r.salle.name,
        reservation_date=r.reservation_date,
        start_time=start,
        end_time=end,
        purpose=r.purpose,
        nb_people=r.nb_people,
        billing_mode=r.billing_mode,
        hourly_rate=r.salle.hourly_rate,
        minutes=(end.hour * 60 + end.minute) - (start.hour * 60 + start.minute),
    )


def receipt_html(receipt: ReceiptOut) -> str:
    """The saved copy of the receipt: a standalone page that prints on its own."""
    h = receipt.minutes // 60
    m = f" {receipt.minutes % 60:02d}" if receipt.minutes % 60 else ""
    rule = (
        "Tarif journée"
        if receipt.billing_mode == "DAILY"
        else f"{_money(receipt.hourly_rate)} × {h} h{m}"
    )
    rows = [
        ("Client", receipt.client_name),
        ("Réservation", f"n° {receipt.reservation_id}, {receipt.salle_name}"),
        (
            "Créneau",
            f"{receipt.reservation_date:%d/%m/%Y}, "
            f"{receipt.start_time:%H:%M} – {receipt.end_time:%H:%M}",
        ),
        ("Objet", f"{_PURPOSES[receipt.purpose]}, {receipt.nb_people} pers."),
        ("Calcul", rule),
        ("Total payé", _money(receipt.amount)),
        ("Mode", _METHODS[receipt.method]),
        ("Payé le", f"{receipt.paid_at:%d/%m/%Y %H:%M}"),
        ("Encaissé par", receipt.agent_name),
    ]
    lines = "\n".join(f"<tr><th>{escape(k)}</th><td>{escape(v)}</td></tr>" for k, v in rows)
    return f"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Reçu {escape(receipt.receipt_number)}</title>
<style>body{{font:15px system-ui,sans-serif;max-width:520px;margin:40px auto;color:#1b1c1f}}
th{{text-align:left;font-weight:400;color:#5f6168;padding:6px 24px 6px 0}}
td{{padding:6px 0}}</style>
</head><body>
<h1>calma</h1>
<p>Reçu de paiement <strong>{escape(receipt.receipt_number)}</strong></p>
<table>
{lines}
</table>
<p>Calma WorkSpace. Merci de votre visite.</p>
</body></html>
"""


def generate_receipt(db: Session, payment_id: int) -> ReceiptOut:
    """Sequence diagram of US 4.3: collect the payment, reservation, client and room,
    generate the number and the receipt, save the file, then store its number and path.
    Asking again gives back the same receipt."""
    payment = db.get(
        Payment,
        payment_id,
        options=[
            joinedload(Payment.agent),
            joinedload(Payment.reservation).joinedload(Reservation.salle),
            joinedload(Payment.reservation)
            .joinedload(Reservation.organizer)
            .joinedload(Client.user),
        ],
    )
    if payment is None:
        raise PaymentNotFoundError()
    if payment.status != PaymentStatus.PAID or payment.paid_at is None:
        raise ConflictError("Ce paiement n'est pas encaissé : pas de reçu.")
    if payment.receipt_number is None:
        payment.receipt_number = f"R-{payment.paid_at.year}-{payment.id:06d}"
    receipt = _receipt(payment)
    folder = get_settings().receipts_dir
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{payment.receipt_number}.html"
    (folder / name).write_text(receipt_html(receipt), encoding="utf-8")
    if payment.receipt_path != name:
        payment.receipt_path = name
        db.commit()
    return receipt
