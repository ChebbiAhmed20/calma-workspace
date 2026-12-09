import { describe, expect, it } from 'vitest'
import { hours, summarize, type Dashboard, type DashboardReservation } from './dashboard'

const person = { id: 4, first_name: 'Yasmine', last_name: 'Ben Salah' }
const booking = (salle_id: number, start: string, end: string, status = 'CONFIRMED'): DashboardReservation => ({
  id: Math.random(),
  salle_id,
  purpose: 'MEETING',
  start_time: `${start}:00`,
  end_time: `${end}:00`,
  nb_people: 2,
  status: status as DashboardReservation['status'],
  organizer: person,
})
const day = (reservations: DashboardReservation[]): Dashboard => ({
  date: '2030-01-09',
  opening_time: '08:00:00',
  closing_time: '20:00:00',
  reservations,
  week: [{ date: '2030-01-07', booked_minutes: 360 }],
})

describe('summarize', () => {
  const d = day([
    booking(1, '08:00', '09:00'),
    booking(1, '10:00', '12:00', 'PENDING'),
    booking(2, '14:00', '17:00', 'PENDING'),
  ])
  const s = summarize(d, [1, 2, 3], 10 * 60 + 30)

  it('measures occupancy against every room and every opening hour', () => {
    expect(s.bookedMinutes).toBe(6 * 60)
    expect(s.openMinutes).toBe(3 * 12 * 60)
    expect(s.occupancy).toBe(17)
    expect(s.week[0].occupancy).toBe(17)
  })

  it('splits the day around now', () => {
    expect([s.done, s.ongoing, s.upcoming]).toEqual([1, 1, 1])
    expect([...s.busyNow]).toEqual([1])
    expect(s.freeNow).toBe(2)
    expect(s.pending).toBe(2)
    expect(s.nextArrivals.map((r) => r.salle_id)).toEqual([2])
  })

  it('a reservation ending now is over', () => {
    expect(summarize(d, [1, 2, 3], 9 * 60).done).toBe(1)
  })

  it('knows when the centre is closed, and survives no rooms', () => {
    expect(summarize(d, [1], 7 * 60).open).toBe(false)
    expect(summarize(d, [1], 20 * 60).open).toBe(false)
    expect(summarize(day([]), [], 600).occupancy).toBe(0)
  })
})

it('formats hours', () => {
  expect(hours(42 * 60)).toBe('42 h')
  expect(hours(90)).toBe('1 h 30')
  expect(hours(65)).toBe('1 h 05')
})
