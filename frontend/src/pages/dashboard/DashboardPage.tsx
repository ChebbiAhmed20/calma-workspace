// The manager's home: today at a glance (figures, room-by-room timeline, next arrivals, week).
import { Badge, Button, Group, Stack, Text, Title } from '@mantine/core'
import { IconDoor } from '@tabler/icons-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { Timeline } from '../../components/Timeline'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/StateViews'
import { dashboardApi, hours, summarize } from '../../dashboard'
import { GROUP_PURPOSE_LABELS, PURPOSE_LABELS, STATUS_COLORS, STATUS_LABELS } from '../../labels'
import { fullName } from '../../reservations'
import { roomsApi } from '../../rooms'
import { useLoad } from '../../useLoad'

const minutesNow = () => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

const dayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const longDay = (iso: string) => {
  const text = dayOf(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const shortWeekday = (iso: string) => dayOf(iso).toLocaleDateString('fr-FR', { weekday: 'short' })
const hhmm = (t: string) => t.slice(0, 5)
const PURPOSES: Record<string, string> = { ...PURPOSE_LABELS, ...GROUP_PURPOSE_LABELS }
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const andList = (items: string[]) => new Intl.ListFormat('fr', { type: 'conjunction' }).format(items)

export function DashboardPage() {
  const data = useLoad(() => Promise.all([dashboardApi.today(), roomsApi.list()]))
  // The "now" line and the figures move with the clock.
  const [now, setNow] = useState(minutesNow)
  useEffect(() => {
    const timer = setInterval(() => setNow(minutesNow()), 60_000)
    return () => clearInterval(timer)
  }, [])

  if (data.loading) return <ListSkeleton rows={5} />
  if (data.error || !data.data) return <ErrorState message={data.error ?? ''} onRetry={data.reload} />

  const [day, rooms] = data.data
  const s = summarize(day, rooms.map((r) => r.id), now)
  const busyNames = rooms.filter((r) => s.busyNow.has(r.id)).map((r) => r.name)
  const roomName = new Map(rooms.map((r) => [r.id, r.name]))

  return (
    <>
      <PageHeader
        title={longDay(day.date)}
        description={`Le centre est ouvert de ${hhmm(day.opening_time)} à ${hhmm(day.closing_time)}.`}
        actions={
          <Button component={Link} to="/salles" variant="default">
            Gérer les salles
          </Button>
        }
      />

      {rooms.length === 0 ? (
        <EmptyState
          icon={IconDoor}
          title="Aucune salle pour le moment"
          description="Le tableau de bord se remplit dès que le centre a des salles et des réservations."
          action={
            <Button component={Link} to="/salles">
              Créer une salle
            </Button>
          }
        />
      ) : (
        <Stack gap={28} className="calma-rise">
          <div className="calma-panel calma-kpis">
            <Kpi label="Occupation aujourd’hui" value={`${s.occupancy} %`}>
              <div className="calma-meter" aria-hidden="true">
                <i style={{ width: `${Math.min(s.occupancy, 100)}%` }} />
              </div>
              {hours(s.bookedMinutes)} réservées sur {hours(s.openMinutes)} ouvertes
            </Kpi>
            <Kpi label="Réservations aujourd’hui" value={day.reservations.length}>
              {day.reservations.length === 0
                ? 'Aucune réservation pour le moment'
                : `${plural(s.done, 'terminée', 'terminées')}, ${s.ongoing} en cours, ${s.upcoming} à venir`}
            </Kpi>
            <Kpi
              label="Salles libres maintenant"
              value={
                <>
                  {s.freeNow}{' '}
                  <Text span fz={16} fw={500} c="dimmed">
                    sur {rooms.length}
                  </Text>
                </>
              }
            >
              {!s.open
                ? 'Le centre est fermé en ce moment'
                : busyNames.length === 0
                  ? 'Aucune salle n’est occupée'
                  : `${andList(busyNames)} ${busyNames.length > 1 ? 'sont occupées' : 'est occupée'}`}
            </Kpi>
            <Kpi label="Paiements en attente" value={s.pending}>
              {s.pending === 0 ? 'Toutes les réservations du jour sont payées' : 'Pour des réservations d’aujourd’hui'}
            </Kpi>
          </div>

          <section className="calma-panel" style={{ padding: 24 }} aria-labelledby="tl-title">
            <Group justify="space-between" mb={16}>
              <Title order={2} fz={19} id="tl-title">
                Aujourd’hui, salle par salle
              </Title>
              <Group gap={18} fz={13} c="dimmed" aria-hidden="true">
                <span className="calma-key" data-status="CONFIRMED">Confirmée</span>
                <span className="calma-key" data-status="PENDING">Paiement en attente</span>
              </Group>
            </Group>
            <Timeline rooms={rooms} reservations={day.reservations} opening={s.opening} closing={s.closing} now={now} />
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 28 }}>
            <section className="calma-panel" style={{ padding: 24 }} aria-labelledby="next-title">
              <Title order={2} fz={19} id="next-title">
                Prochaines arrivées
              </Title>
              {s.nextArrivals.length === 0 ? (
                <Text c="dimmed" mt={12}>
                  Plus aucune arrivée prévue aujourd’hui.
                </Text>
              ) : (
                <ul className="calma-arrivals">
                  {s.nextArrivals.map((r) => (
                    <li key={r.id}>
                      <div style={{ minWidth: 0 }}>
                        <Text fw={600} className="calma-num">
                          {hhmm(r.start_time)}
                        </Text>
                        <Text fz={13} c="dimmed" truncate>
                          {roomName.get(r.salle_id)}
                        </Text>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <Text fw={500} truncate>
                          {fullName(r.organizer)}
                        </Text>
                        <Text fz={13} c="dimmed">
                          {PURPOSES[r.purpose] ?? r.purpose}, {plural(r.nb_people, 'personne', 'personnes')}
                        </Text>
                      </div>
                      <Badge color={STATUS_COLORS[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="calma-panel calma-week-panel" aria-labelledby="week-title">
              <Title order={2} fz={19} id="week-title">
                Cette semaine
              </Title>
              <Text fz={13} c="dimmed" mt={4}>
                Occupation par jour, toutes salles
              </Text>
              <ol className="calma-week">
                {s.week.map((d) => (
                  <li key={d.date} aria-current={d.date === day.date ? 'date' : undefined}>
                    <em className="calma-num">{d.occupancy} %</em>
                    <i style={{ height: `${Math.max(Math.min(d.occupancy, 100), 2)}%` }} aria-hidden="true" />
                    <span>{shortWeekday(d.date)}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </Stack>
      )}
    </>
  )
}

function Kpi({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  return (
    <div>
      <Text fz={14} c="dimmed">
        {label}
      </Text>
      <Text fz={34} fw={600} lh={1.2} mt={6} className="calma-num calma-tight">
        {value}
      </Text>
      <Text fz={13} c="dimmed" mt={4}>
        {children}
      </Text>
    </div>
  )
}
