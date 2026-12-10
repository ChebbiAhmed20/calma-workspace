// Pure availability logic for the Explorer chips and the room page's booking checks.
// Mirrors backend/app/rooms/service.py `overlaps`; the backend still decides (409 on conflict).
import type { AvailabilityQuery, BusySlot } from './rooms'

/** "HH:MM" or "HH:MM:SS" → minutes since midnight. */
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Minutes since midnight → "HH:MM". */
export const toTime = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** True if [start, end) comes closer than `buffer` minutes to [otherStart, otherEnd) (all in minutes). */
export const overlaps = (start: number, end: number, otherStart: number, otherEnd: number, buffer = 0) =>
  otherStart < end + buffer && otherEnd + buffer > start

export type Status =
  | { kind: 'free'; until: string; allDay: boolean }
  | { kind: 'busy'; until: string }
  | { kind: 'closed'; until?: string }

/**
 * A room's state at minute `at` of a day, from its busy slots and the opening hours.
 * Before opening, report the time the centre opens; after closing, it stays closed for today.
 */
export function roomStatus(busy: BusySlot[], at: number, opening: number, closing: number): Status {
  if (at < opening) return { kind: 'closed', until: toTime(opening) }
  if (at >= closing) return { kind: 'closed' }
  const now = at
  const slots = busy.map((b) => [toMinutes(b.start_time), toMinutes(b.end_time)]).sort((a, b) => a[0] - b[0])
  const current = slots.find(([s, e]) => s <= now && now < e)
  if (current) {
    // Back-to-back bookings: busy until the last one in the chain ends.
    let until = current[1]
    for (const [s, e] of slots) if (s <= until && e > until) until = e
    return { kind: 'busy', until: toTime(until) }
  }
  const next = slots.find(([s]) => s > now)
  const until = next ? next[0] : closing
  return { kind: 'free', until: toTime(until), allDay: now === opening && until === closing }
}

/** Why a wanted slot cannot be booked, or null if the app sees no problem. */
export function slotProblem(
  start: string,
  end: string,
  busy: BusySlot[],
  opts: { opening: string; closing: string; buffer: number; earliest?: string },
): string | null {
  if (!start || !end) return null
  const [s, e] = [toMinutes(start), toMinutes(end)]
  if (s < toMinutes(opts.opening) || e > toMinutes(opts.closing))
    return `Le centre est ouvert de ${opts.opening.slice(0, 5)} à ${opts.closing.slice(0, 5)}.`
  if (e <= s) return 'Le départ doit être après l’arrivée.'
  if (opts.earliest && s < toMinutes(opts.earliest)) return 'Cet horaire est déjà passé.'
  const slots = busy.map((b) => [toMinutes(b.start_time), toMinutes(b.end_time)])
  if (slots.some(([bs, be]) => overlaps(s, e, bs, be))) return 'La salle est déjà réservée sur ce créneau.'
  if (slots.some(([bs, be]) => overlaps(s, e, bs, be, opts.buffer)))
    return `Il faut laisser ${opts.buffer} min de nettoyage entre deux réservations.`
  return null
}

/** The search kept in the URL (?date=&debut=&fin=&personnes=), or null when there is none. */
export function readSearch(params: URLSearchParams): AvailabilityQuery | null {
  const date = params.get('date')
  const start_time = params.get('debut')
  const end_time = params.get('fin')
  const nb = Number(params.get('personnes'))
  if (!date || !start_time || !end_time || !Number.isInteger(nb) || nb < 1) return null
  return { date, start_time, end_time, nb_people: nb }
}

/** "?date=…&debut=…" for a search, to carry it from page to page ("" for none). */
export const carrySearch = (q: AvailabilityQuery | null) =>
  q ? `?${new URLSearchParams({ date: q.date, debut: q.start_time, fin: q.end_time, personnes: String(q.nb_people) })}` : ''
