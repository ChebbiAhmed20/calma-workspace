// Manager dashboard: API (GET /tableau-de-bord) and the figures computed from it.
import { apiFetch } from './api'
import { toMinutes } from './availability'
import type { Person, ReservationStatus } from './reservations'

export type DashboardReservation = {
  id: number
  salle_id: number
  purpose: string
  start_time: string // HH:MM:SS
  end_time: string
  nb_people: number
  status: ReservationStatus
  organizer: Person
}

export type Dashboard = {
  date: string // YYYY-MM-DD, the server's today
  opening_time: string
  closing_time: string
  reservations: DashboardReservation[] // not cancelled, by start time
  week: { date: string; booked_minutes: number }[] // Monday to Sunday
}

export const dashboardApi = { today: () => apiFetch<Dashboard>('/tableau-de-bord') }

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part * 100) / whole) : 0)

/** Today's figures, at `now` (minutes since midnight), for `roomIds` (every room of the centre). */
export function summarize(d: Dashboard, roomIds: number[], now: number) {
  const opening = toMinutes(d.opening_time)
  const closing = toMinutes(d.closing_time)
  // Minutes the centre can sell in a day: every room, all opening hours.
  const capacity = (closing - opening) * roomIds.length
  const span = (r: DashboardReservation) => [toMinutes(r.start_time), toMinutes(r.end_time)] as const

  const booked = d.reservations.reduce((sum, r) => sum + span(r)[1] - span(r)[0], 0)
  const done = d.reservations.filter((r) => span(r)[1] <= now)
  const ongoing = d.reservations.filter((r) => span(r)[0] <= now && now < span(r)[1])
  const upcoming = d.reservations.filter((r) => now < span(r)[0])
  const busyNow = new Set(ongoing.map((r) => r.salle_id))

  return {
    opening,
    closing,
    open: opening <= now && now < closing,
    bookedMinutes: booked,
    openMinutes: capacity,
    occupancy: percent(booked, capacity),
    done: done.length,
    ongoing: ongoing.length,
    upcoming: upcoming.length,
    busyNow,
    freeNow: roomIds.filter((id) => !busyNow.has(id)).length,
    pending: d.reservations.filter((r) => r.status === 'PENDING').length,
    nextArrivals: [...upcoming].sort((a, b) => span(a)[0] - span(b)[0]).slice(0, 4),
    week: d.week.map((day) => ({ ...day, occupancy: percent(day.booked_minutes, capacity) })),
  }
}

/** "42 h" or "42 h 30". */
export function hours(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
