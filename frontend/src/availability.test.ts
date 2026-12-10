import { describe, expect, it } from 'vitest'
import { roomStatus, slotProblem, toMinutes } from './availability'

const slot = (start_time: string, end_time: string) => ({ salle_id: 1, start_time, end_time })
const OPEN = toMinutes('08:00')
const CLOSE = toMinutes('20:00')

describe('roomStatus', () => {
  it('is closed before opening and reports when it opens', () => {
    expect(roomStatus([], toMinutes('06:00'), OPEN, CLOSE)).toEqual({ kind: 'closed', until: '08:00' })
  })

  it('is free until the next booking', () => {
    expect(roomStatus([slot('14:00:00', '16:00:00')], toMinutes('10:30'), OPEN, CLOSE)).toEqual({
      kind: 'free',
      until: '14:00',
      allDay: false,
    })
  })

  it('is busy until the end of back-to-back bookings', () => {
    const busy = [slot('10:00:00', '11:00:00'), slot('11:00:00', '12:30:00')]
    expect(roomStatus(busy, toMinutes('10:15'), OPEN, CLOSE)).toEqual({ kind: 'busy', until: '12:30' })
  })

  it('is closed after closing time and shows a booking that lasts until closing as busy', () => {
    expect(roomStatus([], toMinutes('20:00'), OPEN, CLOSE)).toEqual({ kind: 'closed' })
    expect(roomStatus([slot('18:00:00', '20:00:00')], toMinutes('19:00'), OPEN, CLOSE)).toEqual({
      kind: 'busy',
      until: '20:00',
    })
  })
})

describe('slotProblem', () => {
  const opts = { opening: '08:00:00', closing: '20:00:00', buffer: 15 }
  const busy = [slot('10:00:00', '12:00:00')]

  it('accepts a free slot', () => {
    expect(slotProblem('13:00', '14:00', busy, opts)).toBeNull()
  })

  it('refuses outside opening hours, reversed times and past times', () => {
    expect(slotProblem('07:00', '09:00', busy, opts)).toMatch(/ouvert de 08:00 à 20:00/)
    expect(slotProblem('15:00', '14:00', busy, opts)).toMatch(/après l’arrivée/)
    expect(slotProblem('09:00', '09:30', busy, { ...opts, earliest: '09:10' })).toMatch(/déjà passé/)
  })

  it('refuses an overlap, then a gap shorter than the cleaning buffer', () => {
    expect(slotProblem('11:00', '13:00', busy, opts)).toMatch(/déjà réservée/)
    expect(slotProblem('12:05', '13:00', busy, opts)).toMatch(/15 min de nettoyage/)
    expect(slotProblem('12:15', '13:00', busy, opts)).toBeNull()
  })
})
