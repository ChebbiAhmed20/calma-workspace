// One lane per room from opening to closing time; each reservation is a block.
// Used by the manager dashboard and the tracking agent's day planning (US 4.4).
import { Text } from '@mantine/core'
import { toMinutes, toTime } from '../availability'
import { SALLE_TYPE_LABELS, STATUS_LABELS } from '../labels'
import { fullName, type Person } from '../reservations'
import type { Salle } from '../rooms'
import { RoomPhoto } from './RoomBits'

export type TimelineReservation = {
  id: number
  salle_id: number
  start_time: string // HH:MM:SS
  end_time: string
  status: string
  organizer: Person
}

type Props<R extends TimelineReservation> = {
  rooms: Pick<Salle, 'id' | 'name' | 'type' | 'capacity' | 'photo_url'>[]
  reservations: R[]
  opening: number // minutes since midnight
  closing: number
  now: number // -1 hides the "now" line
  /** With it, each block is a button that opens the reservation. */
  onSelect?: (r: R) => void
  selectedId?: number
}

const hhmm = (t: string) => t.slice(0, 5)

export function Timeline<R extends TimelineReservation>({ rooms, reservations, opening, closing, now, onSelect, selectedId }: Props<R>) {
  const span = closing - opening
  const at = (minutes: number) => `${((minutes - opening) * 100) / span}%`
  const marks = Array.from({ length: Math.ceil(span / 60) }, (_, i) => opening + i * 60)
  const grid = { backgroundSize: `calc(100% / ${span / 60}) 100%` }
  const showNow = now >= opening && now < closing

  return (
    <div className="calma-tl">
      <div />
      <div className="calma-tl-hours calma-num" aria-hidden="true">
        {marks.map((m) => (
          <span key={m} style={{ left: at(m) }}>
            {toTime(m).slice(0, 2)}
          </span>
        ))}
      </div>
      {rooms.map((room) => {
        const own = reservations.filter((r) => r.salle_id === room.id)
        return (
          <div key={room.id} style={{ display: 'contents' }}>
            <div className="calma-tl-room">
              <RoomPhoto salle={room} style={{ width: 48, height: 36, flex: 'none', borderRadius: 8 }} />
              <div style={{ minWidth: 0 }}>
                <Text fw={600} fz={14.5} truncate>
                  {room.name}
                </Text>
                <Text fz={12.5} c="dimmed" truncate>
                  {SALLE_TYPE_LABELS[room.type] ?? room.type}, {room.capacity} pers.
                </Text>
              </div>
            </div>
            <ul className="calma-tl-lane" style={grid} aria-label={`Réservations de ${room.name}`}>
              {showNow && <li className="calma-tl-now" style={{ left: at(now) }} aria-hidden="true" />}
              {own.length === 0 && <li className="calma-visually-hidden">Libre toute la journée</li>}
              {own.map((r) => {
                const label = `${fullName(r.organizer)}, ${hhmm(r.start_time)} – ${hhmm(r.end_time)}, ${STATUS_LABELS[r.status]}`
                const content = (
                  <>
                    <span className="calma-visually-hidden">{label}</span>
                    <b aria-hidden="true">{fullName(r.organizer)}</b>
                    <span aria-hidden="true" className="calma-num">
                      {hhmm(r.start_time)} – {hhmm(r.end_time)}
                    </span>
                  </>
                )
                return (
                  <li
                    key={r.id}
                    className="calma-tl-block"
                    data-status={r.status}
                    data-selected={r.id === selectedId || undefined}
                    title={label}
                    style={{ left: at(toMinutes(r.start_time)), width: at(opening + toMinutes(r.end_time) - toMinutes(r.start_time)) }}
                  >
                    {onSelect ? (
                      <button type="button" className="calma-tl-hit" onClick={() => onSelect(r)} aria-pressed={r.id === selectedId}>
                        {content}
                      </button>
                    ) : (
                      content
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </div>
  )
}
