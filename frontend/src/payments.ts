// Payment desk API (backend/app/payments/router.py), for the payment agent.
import { apiFetch } from './api'
import type { Person, ReservationStatus } from './reservations'

export type PaymentMethod = 'CASH' | 'ONLINE_CARD' | 'TRANSFER'

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Espèces',
  ONLINE_CARD: 'Carte',
  TRANSFER: 'Virement',
}

export type Payment = {
  id: number
  reservation_id: number
  amount: string
  method: PaymentMethod
  status: 'PENDING' | 'PAID' | 'REFUNDED'
  paid_at: string | null
  receipt_number: string | null
}

/** A booking at the desk: what to collect and how its price was made. */
export type DeskReservation = {
  id: number
  salle_name: string
  reservation_date: string
  start_time: string
  end_time: string
  purpose: string
  nb_people: number
  billing_mode: 'HOURLY' | 'DAILY'
  total_price: string
  hourly_rate: string
  status: ReservationStatus
  organizer: Person
  payment: Payment | null
}

export type DeskScope = 'a-encaisser' | 'payees'

export const paymentsApi = {
  reservations: (date: string, scope: DeskScope) =>
    apiFetch<DeskReservation[]>(`/paiements/reservations?${new URLSearchParams({ date, scope })}`),
  record: (data: { reservation_id: number; amount: string; method: PaymentMethod }) =>
    apiFetch<Payment>('/paiements', { method: 'POST', body: JSON.stringify(data) }),
}

/** POST /paiements/{id}/recu (US 4.3): what the printed receipt shows. */
export type Receipt = {
  receipt_number: string
  payment_id: number
  amount: string
  method: PaymentMethod
  paid_at: string
  agent_name: string
  client_name: string
  reservation_id: number
  salle_name: string
  reservation_date: string
  start_time: string
  end_time: string
  purpose: string
  nb_people: number
  billing_mode: 'HOURLY' | 'DAILY'
  hourly_rate: string
  minutes: number
}

/** Generates the receipt the first time, gives the same one back afterwards. */
export const receiptApi = {
  generate: (paymentId: number) => apiFetch<Receipt>(`/paiements/${paymentId}/recu`, { method: 'POST' }),
}
