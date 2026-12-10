// Tracking agent's day planning (GET /planning/jour, backend/app/reservations/router.py).
import { apiFetch } from './api'
import type { Person, ReservationStatus } from './reservations'
import type { Salle } from './rooms'

export type PlanningReservation = {
  id: number
  salle_id: number
  purpose: string
  start_time: string // HH:MM:SS
  end_time: string
  nb_people: number
  status: ReservationStatus
  organizer: Person
  participants: Person[]
  total_price: string
  created_at: string
}

export type PlanningRoom = Salle & { occupied: boolean; reservations: PlanningReservation[] }

export type Planning = {
  date: string
  opening_time: string
  closing_time: string
  rooms: PlanningRoom[]
}

export const planningApi = {
  day: (date: string) => apiFetch<Planning>(`/planning/jour?${new URLSearchParams({ date })}`),
}
