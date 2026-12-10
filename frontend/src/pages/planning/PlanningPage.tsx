// CW-20 / US 4.4: the tracking agent's day planning, to know which rooms are taken.
// Every room is a lane from opening to closing; a click on a booking shows it (read-only).
import { Badge, Button, Drawer, Group, SegmentedControl, Stack, Text } from '@mantine/core'
import { IconChevronLeft, IconChevronRight, IconDoor } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useEffect, useState } from 'react'
import { toMinutes } from '../../availability'
import { PageHeader } from '../../components/PageHeader'
import { Money } from '../../components/RoomBits'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/StateViews'
import { Timeline } from '../../components/Timeline'
import { GROUP_PURPOSE_LABELS, PURPOSE_LABELS, SALLE_TYPE_LABELS, STATUS_COLORS, STATUS_LABELS } from '../../labels'
import { planningApi, type PlanningReservation } from '../../planning'
import { fullName } from '../../reservations'
import { useLoad } from '../../useLoad'

const PURPOSES: Record<string, string> = { ...PURPOSE_LABELS, ...GROUP_PURPOSE_LABELS }
const today = () => dayjs().format('YYYY-MM-DD')
const minutesNow = () => dayjs().hour() * 60 + dayjs().minute()
const hhmm = (t: string) => t.slice(0, 5)
const longDay = (iso: string) => {
  const text = dayjs(iso).locale('fr').format('dddd D MMMM YYYY')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function PlanningPage() {
  const [date, setDate] = useState(today)
  const [type, setType] = useState('ALL')
  const [selected, setSelected] = useState<PlanningReservation | null>(null)
  const plan = useLoad(() => planningApi.day(date), [date])
  const [now, setNow] = useState(minutesNow)
  useEffect(() => {
    const timer = setInterval(() => setNow(minutesNow()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const shift = (days: number) => setDate(dayjs(date).add(days, 'day').format('YYYY-MM-DD'))

  const p = plan.data
  const rooms = (p?.rooms ?? []).filter((r) => type === 'ALL' || r.type === type)
  const reservations = rooms.flatMap((r) => r.reservations)
  const room = selected && p?.rooms.find((r) => r.id === selected.salle_id)
  const opening = p ? toMinutes(p.opening_time) : 0
  const closing = p ? toMinutes(p.closing_time) : 0
  const booked = reservations.reduce((sum, r) => sum + toMinutes(r.end_time) - toMinutes(r.start_time), 0)
  const occupancy = rooms.length && closing > opening ? Math.round((booked * 100) / ((closing - opening) * rooms.length)) : 0
  const free = rooms.filter((r) => !r.occupied).length

  return (
    <>
      <PageHeader title="Planning du jour" description="Les salles occupées et libres, réservation par réservation." />

      <Group justify="space-between" mb="md" gap="md">
        <Group gap="xs">
          <Button variant="default" px={10} aria-label="Jour précédent" onClick={() => shift(-1)}>
            <IconChevronLeft size={16} />
          </Button>
          <Button variant="default" onClick={() => setDate(today())}>
            Aujourd’hui
          </Button>
          <Button variant="default" px={10} aria-label="Jour suivant" onClick={() => shift(1)}>
            <IconChevronRight size={16} />
          </Button>
          <Text fw={600} fz="lg" ml={6} aria-live="polite">
            {longDay(date)}
          </Text>
        </Group>
        <SegmentedControl
          aria-label="Type de salle"
          value={type}
          onChange={setType}
          data={[{ value: 'ALL', label: 'Toutes' }, ...Object.entries(SALLE_TYPE_LABELS).map(([value, label]) => ({ value, label }))]}
        />
      </Group>

      {plan.loading && <ListSkeleton rows={5} />}
      {plan.error && <ErrorState message={plan.error} onRetry={plan.reload} />}
      {p && rooms.length === 0 && (
        <EmptyState icon={IconDoor} title="Aucune salle de ce type" description="Choisissez « Toutes » pour voir chaque salle." />
      )}
      {p && rooms.length > 0 && (
        <Stack gap={10} className="calma-rise">
          <Group justify="space-between">
            <Group gap={18} fz={13} c="dimmed" aria-hidden="true">
              <span className="calma-key" data-status="CONFIRMED">Confirmée</span>
              <span className="calma-key" data-status="PENDING">Paiement en attente</span>
            </Group>
            <Text fz={13} c="dimmed">
              Occupation du jour :{' '}
              <Text span fw={600} c="gray.9">
                {occupancy} %
              </Text>
              , {free} salle{free > 1 ? 's' : ''} libre{free > 1 ? 's' : ''} toute la journée
            </Text>
          </Group>
          <section className="calma-panel" style={{ padding: 24 }} aria-label="Planning">
            <Timeline
              rooms={rooms}
              reservations={reservations}
              opening={opening}
              closing={closing}
              now={date === today() ? now : -1}
              onSelect={setSelected}
              selectedId={selected?.id}
            />
          </section>
          <Text fz={13} c="dimmed">
            Cliquez sur une réservation pour voir le détail. Une salle sans bloc est libre toute la journée.
          </Text>
        </Stack>
      )}

      <Drawer
        opened={selected !== null}
        onClose={() => setSelected(null)}
        position="right"
        size={400}
        title={
          selected && (
            <Stack gap={0}>
              <Text c="dimmed" fz="sm">
                {room?.name}
              </Text>
              <Text fw={600} fz={24} className="calma-num">
                {hhmm(selected.start_time)} – {hhmm(selected.end_time)}
              </Text>
            </Stack>
          )
        }
      >
        {selected && (
          <Stack gap="lg">
            <Badge color={STATUS_COLORS[selected.status]}>{STATUS_LABELS[selected.status]}</Badge>
            <dl className="calma-kv" style={{ gridTemplateColumns: '120px 1fr', fontSize: 14.5 }}>
              <dt>Organisateur</dt>
              <dd>{fullName(selected.organizer)}</dd>
              <dt>Participants</dt>
              <dd>{selected.participants.length ? selected.participants.map(fullName).join(', ') : 'Aucun'}</dd>
              <dt>Objet</dt>
              <dd>{PURPOSES[selected.purpose] ?? selected.purpose}</dd>
              <dt>Personnes</dt>
              <dd className="calma-num">
                {selected.nb_people} sur {room?.capacity} places
              </dd>
              <dt>Réservée le</dt>
              <dd className="calma-num">{dayjs(selected.created_at).locale('fr').format('D MMMM, HH:mm')}</dd>
              <dt>Montant</dt>
              <dd>
                <Money value={selected.total_price} />
              </dd>
            </dl>
            <Text fz={13} c="dimmed" pt="md" style={{ borderTop: '1px solid var(--calma-border)' }}>
              Lecture seule. Le paiement est encaissé par l’agent de paiement.
            </Text>
          </Stack>
        )}
      </Drawer>
    </>
  )
}
