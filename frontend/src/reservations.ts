// Reservation API (backend/app/reservations/router.py).
import { apiFetch } from './api'

export type ReservationInput = {
  salle_id: number
  reservation_date: string // YYYY-MM-DD
  start_time: string // HH:MM, any minute
  end_time: string
  purpose: string
  nb_people: number
  participant_ids: number[] // other client accounts (US 3.5)
}

export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED'

export type Reservation = Omit<ReservationInput, 'start_time' | 'end_time' | 'participant_ids'> & {
  id: number
  start_time: string // HH:MM:SS
  end_time: string
  billing_mode: 'HOURLY' | 'DAILY'
  total_price: string
  status: ReservationStatus
}

/** GET /reservations/prix (US 4.1): the exact price of a slot before booking it. */
export type Price = {
  billing_mode: 'HOURLY' | 'DAILY'
  total_price: string
  minutes: number
  hourly_rate: string
  daily_rate: string
  hours_price: string // hours x hourly rate, shown when the day rate is cheaper
}

/** Another client as the API shows them: never their email. */
export type Person = { id: number; first_name: string; last_name: string }

export type MyReservation = Reservation & {
  salle_name: string
  is_organizer: boolean
  organizer: Person
  participants: Person[]
}

/** Which of my bookings to list: upcoming (default), past, or cancelled. */
export type ReservationScope = 'upcoming' | 'past' | 'cancelled'

export const fullName = (p: Person) => `${p.first_name} ${p.last_name}`

export const reservationsApi = {
  create: (data: ReservationInput) =>
    apiFetch<Reservation>('/reservations', { method: 'POST', body: JSON.stringify(data) }),
  price: (q: { salle_id: number; reservation_date: string; start_time: string; end_time: string }) =>
    apiFetch<Price>(`/reservations/prix?${new URLSearchParams({ ...q, salle_id: String(q.salle_id) })}`),
  findParticipant: (email: string) =>
    apiFetch<Person>(`/clients/recherche?${new URLSearchParams({ email })}`),
  mine: (scope: ReservationScope = 'upcoming') =>
    apiFetch<MyReservation[]>(`/reservations/mine?${new URLSearchParams({ scope })}`),
  cancel: (id: number) => apiFetch<Reservation>(`/reservations/${id}/cancel`, { method: 'POST' }),
}
