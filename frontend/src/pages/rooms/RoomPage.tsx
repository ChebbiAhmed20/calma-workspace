// A room (GET /salles/{id}) with its equipment and its day, for every logged-in user.
// CW-12 / US 3.1: a client books it from the card beside it (POST /reservations).
// CW-13 / US 3.2: a slot taken meanwhile comes back as 409 and is shown in the card.
// CW-15 / US 3.4 and CW-16 / US 3.5: capacity, and participants for a group.
// CW-17 / US 4.1: the exact price (GET /reservations/prix) before confirming.
// The manager edits or deletes it from the same page.
import {
  Alert,
  Anchor,
  Box,
  Button,
  Group,
  NumberInput,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { DatePickerInput, TimePicker } from '@mantine/dates'
import { IconAlertCircle, IconChevronLeft, IconDoorOff, IconPencil, IconTrash } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api'
import { useAuth } from '../../auth'
import { carrySearch, readSearch, slotProblem, toMinutes, toTime } from '../../availability'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { notifySuccess } from '../../components/notify'
import { Money, RoomPhoto } from '../../components/RoomBits'
import { equipmentIcon } from '../../roomIcons'
import { EmptyState, ErrorState } from '../../components/StateViews'
import { GROUP_PURPOSE_LABELS, options, PURPOSE_LABELS, SALLE_TYPE_LABELS } from '../../labels'
import { reservationsApi, type Person, type Price } from '../../reservations'
import { CLOSING_TIME, equipmentApi, OPENING_TIME, roomsApi, type BusySlot, type DaySlots, type Salle } from '../../rooms'
import { useLoad } from '../../useLoad'
import { ParticipantPicker } from './ParticipantPicker'
import { RoomDrawer } from './RoomDrawer'

const today = () => dayjs().format('YYYY-MM-DD')
const nowTime = () => dayjs().format('HH:mm')

/** "1 h 30" from minutes. */
const duration = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`

function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Anchor component={Link} to={to} c="dimmed" fz="sm" underline="never" display="inline-flex" style={{ alignItems: 'center', gap: 2 }}>
      <IconChevronLeft size={15} stroke={1.8} />
      {label}
    </Anchor>
  )
}

function Section({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  return (
    <Box py={28} style={{ borderTop: first ? undefined : '1px solid var(--calma-border)' }}>
      <Title order={3} mb="md">
        {title}
      </Title>
      {children}
    </Box>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Stack gap={2}>
      <Text fz="sm" c="dimmed">
        {label}
      </Text>
      <Text fz="lg" fw={500}>
        {value}
      </Text>
    </Stack>
  )
}

/** The room's day, hour by hour: free, booked, and the slot being chosen. */
function DayBar({
  date,
  slots,
  busy,
  start,
  end,
}: {
  date: string
  slots: DaySlots | null
  busy: BusySlot[]
  start: string
  end: string
}) {
  if (!slots) return <Skeleton height={44} radius="md" />
  const open = toMinutes(slots.opening_time)
  const close = toMinutes(slots.closing_time)
  const hours = Array.from({ length: Math.ceil((close - open) / 60) }, (_, i) => open + i * 60)
  const ranges = busy.map((b) => [toMinutes(b.start_time), toMinutes(b.end_time)])
  const [cs, ce] = start && end && end > start ? [toMinutes(start), toMinutes(end)] : [-1, -1]
  const now = date === today() ? toMinutes(nowTime()) : -1
  const hit = (h: number, s: number, e: number) => s < h + 60 && e > h

  return (
    <Stack gap={10}>
      <div className="calma-daybar" style={{ gridTemplateColumns: `repeat(${hours.length}, 1fr)` }} aria-hidden="true">
        {hours.map((h) => (
          <span
            key={h}
            data-busy={ranges.some(([s, e]) => hit(h, s, e)) || undefined}
            data-chosen={hit(h, cs, ce) || undefined}
            data-past={h + 60 <= now || undefined}
          />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${hours.length}, 1fr)` }} aria-hidden="true">
        {hours.map((h) => (
          <Text key={h} fz="xs" c="dimmed" className="calma-num">
            {(h - open) % 120 === 0 ? toTime(h).slice(0, 2) + ' h' : ''}
          </Text>
        ))}
      </div>
      <Text fz="sm" c="gray.7">
        {busy.length === 0
          ? `Aucune réservation le ${dayjs(date).locale('fr').format('dddd D MMMM')} : la salle est libre de ${slots.opening_time.slice(0, 5)} à ${slots.closing_time.slice(0, 5)}.`
          : `Déjà réservée le ${dayjs(date).locale('fr').format('dddd D MMMM')} : ${busy
              .map((b) => `de ${b.start_time.slice(0, 5)} à ${b.end_time.slice(0, 5)}`)
              .join(', ')}. Prévoyez ${slots.buffer_minutes} min de nettoyage entre deux réservations.`}
      </Text>
    </Stack>
  )
}

type Booking = { date: string | null; start: string; end: string; people: number | string; purpose: string }

function BookingCard({
  salle,
  booking,
  setBooking,
  slots,
  busy,
  onTaken,
}: {
  salle: Salle
  booking: Booking
  setBooking: (b: Booking) => void
  slots: DaySlots | null
  busy: BusySlot[]
  onTaken: () => void
}) {
  const navigate = useNavigate()
  const [participants, setParticipants] = useState<Person[]>([])
  const [sending, setSending] = useState(false)
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const people = Number(booking.people)
  const group = people > 1
  const purposes = options(group ? { ...PURPOSE_LABELS, ...GROUP_PURPOSE_LABELS } : PURPOSE_LABELS)
  // A group purpose falls back when the count goes back to one person.
  const purpose = purposes.some((p) => p.value === booking.purpose) ? booking.purpose : 'PERSONAL_REVISION'
  const set = (patch: Partial<Booking>) => {
    setServerError(null)
    setBooking({ ...booking, ...patch })
  }

  const missing = !booking.date || !booking.start || !booking.end
  const problem =
    missing
      ? 'Choisissez une date, une arrivée et un départ.'
      : !Number.isInteger(people) || people < 1
        ? 'Au moins une personne.'
        : people > salle.capacity
          ? `Cette salle accueille ${salle.capacity} personne${salle.capacity > 1 ? 's' : ''} au plus.`
          : slotProblem(booking.start, booking.end, busy, {
              opening: slots?.opening_time ?? OPENING_TIME,
              closing: slots?.closing_time ?? CLOSING_TIME,
              buffer: slots?.buffer_minutes ?? 0,
              earliest: booking.date === today() ? nowTime() : undefined,
            })
  // US 4.1: the server prices every valid slot; a stale answer (older slot) is not shown.
  const priceKey = problem ? null : `${booking.date} ${booking.start} ${booking.end}`
  const quote = useLoad(
    () =>
      priceKey
        ? reservationsApi
            .price({ salle_id: salle.id, reservation_date: booking.date!, start_time: booking.start, end_time: booking.end })
            .then((p) => ({ ...p, key: priceKey }))
        : Promise.resolve(null),
    [priceKey],
  )
  const price = quote.data?.key === priceKey ? quote.data : null
  // Shown only when the client has typed a slot, or tried to book.
  const shownProblem = problem && (tried || !missing) ? problem : null

  async function book() {
    setTried(true)
    if (problem) return
    setSending(true)
    setServerError(null)
    try {
      const r = await reservationsApi.create({
        salle_id: salle.id,
        reservation_date: booking.date!,
        start_time: booking.start,
        end_time: booking.end,
        purpose,
        nb_people: people,
        participant_ids: group ? participants.map((p) => p.id) : [],
      })
      navigate('/mes-reservations', {
        state: { booked: { id: r.id, salle: salle.name, date: booking.date, start: booking.start, end: booking.end, participants: group ? participants.length : 0 } },
      })
    } catch (err) {
      setServerError(errorMessage(err))
      if (err instanceof ApiError && err.status === 409) onTaken()
    } finally {
      setSending(false)
    }
  }

  return (
    <Box className="calma-booking" p={24}>
      <Text fz="xl" fw={600} mb={18}>
        <Money value={salle.hourly_rate} />{' '}
        <Text span fz="md" fw={400} c="dimmed">
          / heure
        </Text>
      </Text>

      <div className="calma-fieldbox">
        <div className="calma-fieldrow">
          <div className="calma-field">
            <DatePickerInput
              label="Date"
              minDate={today()}
              valueFormat="ddd D MMM YYYY"
              value={booking.date}
              onChange={(d) => set({ date: d })}
            />
          </div>
          <div className="calma-field">
            {salle.type === 'INDIVIDUAL' ? (
              <>
                <Text fz={11.5} fw={600} c="gray.9">
                  Personnes
                </Text>
                <Text fz="md" c="gray.7" lh="28px">
                  1 personne
                </Text>
              </>
            ) : (
              <NumberInput
                label="Personnes"
                min={1}
                max={salle.capacity}
                allowDecimal={false}
                allowNegative={false}
                hideControls
                value={booking.people}
                onChange={(v) => set({ people: v })}
              />
            )}
          </div>
        </div>
        <div className="calma-fieldrow">
          <div className="calma-field">
            <TimePicker label="Arrivée" value={booking.start} onChange={(v) => set({ start: v })} />
          </div>
          <div className="calma-field">
            <TimePicker label="Départ" value={booking.end} onChange={(v) => set({ end: v })} />
          </div>
        </div>
        <div className="calma-field">
          <Select
            label="Objet"
            data={purposes}
            value={purpose}
            onChange={(v) => v && set({ purpose: v })}
            allowDeselect={false}
          />
        </div>
      </div>

      {group && (
        <Box mt="md">
          <ParticipantPicker value={participants} onChange={setParticipants} max={people - 1} />
        </Box>
      )}

      {(shownProblem || serverError) && (
        <Alert color="red" variant="light" mt="md" role="alert" icon={<IconAlertCircle size={18} />}>
          {serverError ?? shownProblem}
        </Alert>
      )}

      <Button fullWidth size="lg" mt="lg" loading={sending} onClick={() => void book()}>
        Réserver {salle.name}
      </Button>
      <Text ta="center" fz="sm" c="dimmed" mt={10}>
        Vous ne payez rien maintenant. La réservation reste en attente jusqu’au paiement.
      </Text>

      {price && <PriceLines price={price} />}
    </Box>
  )
}

/** US 4.1: how the total is made, then the total itself. */
function PriceLines({ price }: { price: Price }) {
  const daily = price.billing_mode === 'DAILY'
  return (
    <Stack gap={8} mt="lg" pt="md" style={{ borderTop: '1px solid var(--calma-border)' }} role="group" aria-label="Prix">
      <Group justify="space-between">
        <Text fz="sm" c="gray.7">
          {daily ? (
            `Tarif journée, ${duration(price.minutes)}`
          ) : (
            <>
              <Money value={price.hourly_rate} /> × {duration(price.minutes)}
            </>
          )}
        </Text>
        <Text fz="sm">
          <Money value={price.total_price} />
        </Text>
      </Group>
      <Group justify="space-between" pt={10} style={{ borderTop: '1px solid var(--calma-border)' }}>
        <Text fw={600}>Total</Text>
        <Text fw={600} fz="lg">
          <Money value={price.total_price} />
        </Text>
      </Group>
      {daily && (
        <Text fz="xs" c="dimmed">
          Le tarif journée est moins cher que <Money value={price.hourly_rate} /> × {duration(price.minutes)} (
          <Money value={price.hours_price} />
          ).
        </Text>
      )}
    </Stack>
  )
}

function ManagerCard({ salle, onEdit, onDelete }: { salle: Salle; onEdit: () => void; onDelete: () => void }) {
  return (
    <Box className="calma-booking" p={24}>
      <Stack gap={4} mb="lg">
        <Text fz="xl" fw={600}>
          <Money value={salle.hourly_rate} />{' '}
          <Text span fz="md" fw={400} c="dimmed">
            / heure
          </Text>
        </Text>
        <Text c="dimmed" fz="sm">
          <Money value={salle.daily_rate} /> la journée
        </Text>
      </Stack>
      <Stack gap="xs">
        <Button leftSection={<IconPencil size={16} />} onClick={onEdit}>
          Modifier la salle
        </Button>
        <Button variant="default" color="red" c="red.7" leftSection={<IconTrash size={16} />} onClick={onDelete}>
          Supprimer
        </Button>
      </Stack>
    </Box>
  )
}

export function RoomPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const manager = user?.role === 'MANAGER'
  const client = user?.role === 'CLIENT'
  const search = readSearch(params)
  const back = manager ? { to: '/salles', label: 'Salles' } : { to: `/explorer${carrySearch(search)}`, label: 'Explorer' }

  const [booking, setBooking] = useState<Booking>({
    date: search?.date ?? today(),
    start: search?.start_time ?? '',
    end: search?.end_time ?? '',
    people: search?.nb_people ?? 1,
    purpose: 'PERSONAL_REVISION',
  })
  const day = booking.date ?? today()

  const room = useLoad(() => roomsApi.get(id), [id])
  const slots = useLoad(() => roomsApi.slots(day), [day])
  const equipment = useLoad(() => (manager ? equipmentApi.list() : Promise.resolve([])), [manager])
  const [drawer, setDrawer] = useState({ open: false, key: 0 })
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (!Number.isInteger(id) || room.errorStatus === 404 || room.errorStatus === 422) {
    return (
      <EmptyState
        icon={IconDoorOff}
        title="Cette salle n’existe pas ou a été supprimée"
        action={
          <Button variant="default" onClick={() => navigate(back.to)}>
            Retour
          </Button>
        }
      />
    )
  }
  if (room.error) return <ErrorState message={room.error} onRetry={room.reload} />
  const s = room.data
  if (!s) {
    return (
      <Stack gap="md" aria-busy="true" aria-label="Chargement">
        <Skeleton height={14} width={80} />
        <Skeleton height={36} width={320} />
        <Skeleton height={420} radius="lg" />
      </Stack>
    )
  }

  const busy = (slots.data?.busy ?? []).filter((b) => b.salle_id === s.id)

  return (
    <Box className="calma-rise">
      <BackLink {...back} />
      <Title order={1} mt={8} mb={20}>
        {s.name}
      </Title>

      {/* Without a photo, a short placeholder: no point in a large empty block. */}
      <RoomPhoto salle={s} style={s.photo_url ? { aspectRatio: '21 / 8' } : { height: 160 }} />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gap: 72, marginTop: 8 }}>
        <div>
          <div className="calma-stats">
            <Stat label="Places" value={<>Jusqu’à {s.capacity}</>} />
            <Stat label="Type" value={SALLE_TYPE_LABELS[s.type] ?? s.type} />
            <Stat label="À l’heure" value={<Money value={s.hourly_rate} />} />
            <Stat label="À la journée" value={<Money value={s.daily_rate} />} />
          </div>
          <Section title="Ce que propose la salle">
            {s.equipment.length === 0 ? (
              <Text c="dimmed">Aucun équipement n’est indiqué pour cette salle.</Text>
            ) : (
              <SimpleGrid cols={2} spacing="md" verticalSpacing="md">
                {s.equipment.map((e) => {
                  const Icon = equipmentIcon(e.name)
                  return (
                    <Group key={e.id} gap={14} wrap="nowrap">
                      <Icon size={24} stroke={1.4} />
                      <Text>{e.name}</Text>
                    </Group>
                  )
                })}
              </SimpleGrid>
            )}
          </Section>

          <Section title="Disponibilités du jour">
            {slots.error ? (
              <ErrorState message={slots.error} onRetry={slots.reload} />
            ) : (
              <DayBar date={day} slots={slots.data} busy={busy} start={booking.start} end={booking.end} />
            )}
          </Section>

        </div>

        <Box pt={28}>
          <Box style={{ position: 'sticky', top: 100 }}>
            {client && (
              <BookingCard
                salle={s}
                booking={booking}
                setBooking={setBooking}
                slots={slots.data}
                busy={busy}
                onTaken={slots.reload}
              />
            )}
            {manager && (
              <ManagerCard
                salle={s}
                onEdit={() => setDrawer((d) => ({ open: true, key: d.key + 1 }))}
                onDelete={() => setConfirmOpen(true)}
              />
            )}
          </Box>
        </Box>
      </div>

      {manager && (
        <>
          <RoomDrawer
            key={drawer.key}
            opened={drawer.open}
            onClose={() => setDrawer((d) => ({ ...d, open: false }))}
            salle={s}
            equipment={equipment.data ?? []}
            onSaved={room.reload}
          />
          <ConfirmDialog
            opened={confirmOpen}
            onClose={() => setConfirmOpen(false)}
            title="Supprimer la salle"
            confirmLabel="Supprimer la salle"
            onConfirm={async () => {
              await roomsApi.remove(s.id)
              notifySuccess(`« ${s.name} » supprimée`)
              navigate('/salles', { replace: true })
            }}
          >
            Supprimer définitivement « {s.name} » ? Une salle qui a des réservations ne peut pas être supprimée.
          </ConfirmDialog>
        </>
      )}
    </Box>
  )
}
