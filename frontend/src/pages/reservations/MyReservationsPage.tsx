// CW-16 / US 3.5: the bookings a client organizes or takes part in, in three tabs
// (GET /reservations/mine?scope=upcoming|past|cancelled). The organizer can cancel an upcoming
// one; participants are emailed by the backend.
import { Avatar, Badge, Box, Button, CloseButton, Group, Skeleton, Stack, Tabs, Text, Title, Tooltip } from '@mantine/core'
import { IconCalendarOff, IconCircleCheck } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { notifySuccess } from '../../components/notify'
import { Money, RoomPhoto } from '../../components/RoomBits'
import { EmptyState, ErrorState } from '../../components/StateViews'
import { GROUP_PURPOSE_LABELS, PURPOSE_LABELS } from '../../labels'
import { fullName, reservationsApi, type MyReservation, type Person, type ReservationScope } from '../../reservations'
import { roomsApi, type Salle } from '../../rooms'
import { useLoad } from '../../useLoad'

const PURPOSES = { ...PURPOSE_LABELS, ...GROUP_PURPOSE_LABELS }
const hhmm = (t: string) => t.slice(0, 5)
const when = (r: { reservation_date: string; start_time: string; end_time: string }) =>
  `${dayjs(r.reservation_date).locale('fr').format('dddd D MMMM')}, ${hhmm(r.start_time)} – ${hhmm(r.end_time)}`

const TABS: { value: string; scope: ReservationScope; label: string; empty: string }[] = [
  { value: 'a-venir', scope: 'upcoming', label: 'À venir', empty: 'Aucune réservation à venir' },
  { value: 'passees', scope: 'past', label: 'Passées', empty: 'Aucune réservation passée' },
  { value: 'annulees', scope: 'cancelled', label: 'Annulées', empty: 'Aucune réservation annulée' },
]

const STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Paiement en attente', color: 'amber' },
  CONFIRMED: { label: 'Confirmée', color: 'green' },
  CANCELLED: { label: 'Annulée', color: 'gray' },
  COMPLETED: { label: 'Terminée', color: 'gray' },
}

type Booked = { id: number; salle: string; date: string; start: string; end: string; participants: number }

/** Shown once after booking from a room page. The three steps are the booking's real lifecycle. */
function BookedBanner({ booked, onClose }: { booked: Booked; onClose: () => void }) {
  const steps = ['Réservée', 'Payée', 'Confirmée']
  return (
    <Box className="calma-panel calma-rise" p={24} role="status">
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Group gap={14} align="flex-start" wrap="nowrap">
          <IconCircleCheck size={28} stroke={1.6} color="var(--mantine-color-green-6)" />
          <Stack gap={4}>
            <Text fw={600} fz="lg">
              {booked.salle} est réservée pour vous
            </Text>
            <Text c="gray.7">
              {when({ reservation_date: booked.date, start_time: booked.start, end_time: booked.end })}.{' '}
              {booked.participants > 0 && 'Vos participants ont reçu un email. '}
              Elle reste en attente jusqu’au paiement.
            </Text>
            <Group gap={10} mt={10} component="ol" style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
              {steps.map((s, i) => (
                <Group key={s} component="li" gap={8} wrap="nowrap">
                  <Box
                    w={22}
                    h={22}
                    fz={12}
                    fw={600}
                    style={{
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: 999,
                      background: i === 0 ? 'var(--mantine-color-green-6)' : 'var(--calma-mist)',
                      color: i === 0 ? '#fff' : 'var(--mantine-color-gray-7)',
                    }}
                  >
                    {i + 1}
                  </Box>
                  <Text fz="sm" fw={i === 0 ? 600 : 400} c={i === 0 ? 'gray.9' : 'gray.7'}>
                    {s}
                  </Text>
                  {i < steps.length - 1 && <Box w={28} h={1} bg="gray.3" aria-hidden="true" />}
                </Group>
              ))}
            </Group>
          </Stack>
        </Group>
        <CloseButton aria-label="Fermer le message" onClick={onClose} />
      </Group>
    </Box>
  )
}

function People({ people }: { people: Person[] }) {
  if (people.length === 0) return null
  return (
    <Tooltip label={people.map(fullName).join(', ')}>
      <Avatar.Group spacing={8}>
        {people.slice(0, 3).map((p) => (
          <Avatar key={p.id} size={28} radius="xl" color="dark" variant="light" fz={11}>
            {`${p.first_name[0] ?? ''}${p.last_name[0] ?? ''}`.toUpperCase()}
          </Avatar>
        ))}
        {people.length > 3 && (
          <Avatar size={28} radius="xl" fz={11}>
            +{people.length - 3}
          </Avatar>
        )}
      </Avatar.Group>
    </Tooltip>
  )
}

function Row({ r, salle, onCancel }: { r: MyReservation; salle?: Salle; onCancel?: () => void }) {
  const status = STATUS[r.status] ?? { label: r.status, color: 'gray' }
  const others = r.is_organizer ? r.participants : [r.organizer, ...r.participants]

  return (
    <Group
      role="listitem"
      aria-label={`${r.salle_name}, ${when(r)}`}
      gap={20}
      py={20}
      wrap="nowrap"
      style={{ borderTop: '1px solid var(--calma-border)' }}
    >
      <Link to={`/salles/${r.salle_id}`} aria-label={`Voir ${r.salle_name}`} tabIndex={-1}>
        <RoomPhoto
          salle={salle ?? { name: r.salle_name, type: '', photo_url: null }}
          style={{ width: 132, height: 96, borderRadius: 'var(--mantine-radius-md)' }}
        />
      </Link>

      <Stack gap={4} miw={0} style={{ flex: 1.2 }}>
        <Text fw={600} fz="lg" truncate>
          {r.salle_name}
        </Text>
        <Text fz="sm" c="dimmed">
          {PURPOSES[r.purpose] ?? r.purpose}, {r.nb_people} personne{r.nb_people > 1 ? 's' : ''}.{' '}
          {r.is_organizer ? 'Vous organisez.' : `Organisée par ${fullName(r.organizer)}.`}
        </Text>
      </Stack>

      <Stack gap={2} miw={0} style={{ flex: 1 }}>
        <Text fz="sm" c="dimmed">
          Quand
        </Text>
        <Text c="gray.8" className="calma-num">
          {when(r)}
        </Text>
      </Stack>

      <Stack gap={2} w={110}>
        <Text fz="sm" c="dimmed">
          Montant
        </Text>
        <Text c="gray.8" fw={500}>
          <Money value={r.total_price} />
        </Text>
      </Stack>

      <Group gap={12} w={260} wrap="nowrap">
        <Badge color={status.color}>{status.label}</Badge>
        <People people={others} />
      </Group>

      {onCancel ? (
        <Button w={96} variant="light" color="gray" c="gray.8" onClick={onCancel} aria-label={`Annuler la réservation ${r.salle_name}`}>
          Annuler
        </Button>
      ) : (
        // Keeps the columns aligned with the rows that can be cancelled.
        <Box w={96} aria-hidden="true" />
      )}
    </Group>
  )
}

export function MyReservationsPage() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const tab = TABS.find((t) => t.value === params.get('onglet')) ?? TABS[0]
  const booked = (location.state as { booked?: Booked } | null)?.booked

  const list = useLoad(() => reservationsApi.mine(tab.scope), [tab.scope])
  // Photos only: the bookings still show without them.
  const rooms = useLoad(roomsApi.list)
  const roomById = new Map((rooms.data ?? []).map((s) => [s.id, s]))

  const [target, setTarget] = useState<MyReservation | null>(null) // kept after close: no flicker
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <Stack gap={28}>
      <Title order={1}>Mes réservations</Title>

      {booked && <BookedBanner booked={booked} onClose={() => navigate('.', { replace: true, state: null })} />}

      <Tabs value={tab.value} onChange={(v) => v && setParams(v === 'a-venir' ? {} : { onglet: v })}>
        <Tabs.List>
          {TABS.map((t) => (
            <Tabs.Tab key={t.value} value={t.value} fz="md" fw={500} px={4} mr={24}>
              {t.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>

      <Box aria-live="polite" mt={-28}>
        {list.loading && (
          <Stack gap={0} aria-busy="true" aria-label="Chargement">
            {[0, 1, 2].map((i) => (
              <Group key={i} gap={20} py={20} style={{ borderTop: i ? '1px solid var(--calma-border)' : undefined }}>
                <Skeleton w={132} h={96} radius="md" />
                <Stack gap={8} style={{ flex: 1 }}>
                  <Skeleton h={18} w="30%" />
                  <Skeleton h={14} w="45%" />
                </Stack>
              </Group>
            ))}
          </Stack>
        )}
        {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {list.data && list.data.length === 0 && (
          <EmptyState
            icon={IconCalendarOff}
            title={tab.empty}
            description={tab.scope === 'upcoming' ? 'Trouvez une salle libre et réservez-la en quelques secondes.' : undefined}
            action={
              tab.scope === 'upcoming' && (
                <Button component={Link} to="/explorer">
                  Explorer les salles
                </Button>
              )
            }
          />
        )}
        {list.data && list.data.length > 0 && (
          <div role="list" aria-label={`Réservations ${tab.label.toLowerCase()}`} className="calma-rise">
            {list.data.map((r) => (
              <Row
                key={r.id}
                r={r}
                salle={roomById.get(r.salle_id)}
                onCancel={
                  tab.scope === 'upcoming' && r.is_organizer && r.status === 'PENDING' // paid: cancelled at the desk
                    ? () => {
                        setTarget(r)
                        setConfirmOpen(true)
                      }
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </Box>

      <ConfirmDialog
        opened={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Annuler la réservation ?"
        confirmLabel="Annuler la réservation"
        cancelLabel="Garder"
        onConfirm={async () => {
          if (!target) return
          await reservationsApi.cancel(target.id)
          notifySuccess('Réservation annulée')
          list.reload()
        }}
      >
        {target &&
          `${target.salle_name}, ${when(target)}. ` +
            (target.participants.length ? 'Les participants seront prévenus par email. ' : '') +
            'Le créneau redevient libre.'}
      </ConfirmDialog>
    </Stack>
  )
}
