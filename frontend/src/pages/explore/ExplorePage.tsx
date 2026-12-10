// CW-10 / US 2.2: find the rooms free for a date, a time slot and a group size.
// Before a search, every room shows its live state for today (GET /salles/creneaux).
// The search lives in the URL (?date=&debut=&fin=&personnes=&type=) so the room page and Back keep it.
import { Button, Group, NumberInput, SimpleGrid, Skeleton, Stack, Text, Title, UnstyledButton, VisuallyHidden } from '@mantine/core'
import { DatePickerInput, TimePicker } from '@mantine/dates'
import { isNotEmpty, useForm } from '@mantine/form'
import { IconDoorOff, IconLayoutGrid, IconSearch, IconUsers, IconX, type IconProps } from '@tabler/icons-react'
import type { ComponentType } from 'react'
import dayjs from 'dayjs'
import { Link, useSearchParams } from 'react-router-dom'
import { carrySearch as carry, readSearch as readQuery, roomStatus, toMinutes, type Status } from '../../availability'
import { Money, RoomPhoto } from '../../components/RoomBits'
import { TYPE_ICONS } from '../../roomIcons'
import { EmptyState, ErrorState } from '../../components/StateViews'
import { SALLE_TYPE_LABELS } from '../../labels'
import { CLOSING_TIME, OPENING_TIME, roomsApi, type AvailabilityQuery, type DaySlots, type Salle } from '../../rooms'
import { useLoad } from '../../useLoad'

type Values = { date: string | null; start_time: string; end_time: string; nb_people: number | string }

const today = () => dayjs().format('YYYY-MM-DD')
const nowMinutes = () => dayjs().hour() * 60 + dayjs().minute()
const longDay = (d: string) => dayjs(d).locale('fr').format('dddd D MMMM')

type Chip = { label: string; color: string; closed?: boolean }

function chipFor(status: Status): Chip {
  if (status.kind === 'closed') {
    return {
      label: 'Fermé',
      color: 'var(--mantine-color-gray-5)',
      closed: true,
    }
  }
  if (status.kind === 'busy') return { label: `Occupée jusqu’à ${status.until}`, color: 'var(--mantine-color-amber-6)' }
  return {
    label: status.allDay ? 'Libre toute la journée' : `Libre jusqu’à ${status.until}`,
    color: 'var(--mantine-color-green-6)',
  }
}

function RoomCard({ salle, chip, query }: { salle: Salle; chip?: Chip; query: AvailabilityQuery | null }) {
  return (
    <Link to={`/salles/${salle.id}${carry(query)}`} className="calma-card-link" aria-label={salle.name}>
      <div style={{ position: 'relative' }}>
        <RoomPhoto salle={salle} style={{ aspectRatio: '20 / 19' }} />
        {chip?.closed ? (
          <div className="calma-closed-overlay" role="status">
            Fermé
          </div>
        ) : chip ? (
          <span className="calma-chip" style={{ color: chip.color }}>
            <i />
            <span style={{ color: 'var(--calma-ink)' }}>{chip.label}</span>
          </span>
        ) : null}
      </div>
      <Stack gap={2} mt={12}>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text fw={600} truncate>
            {salle.name}
          </Text>
          <Group gap={4} wrap="nowrap" c="gray.7">
            <IconUsers size={15} stroke={1.7} aria-hidden="true" />
            <Text fz="sm" className="calma-num">
              {salle.capacity}
              <VisuallyHidden> personnes au plus</VisuallyHidden>
            </Text>
          </Group>
        </Group>
        <Text fz="sm" c="dimmed">
          {SALLE_TYPE_LABELS[salle.type] ?? salle.type}
          {salle.equipment.length > 0 && `, ${salle.equipment.length} équipement${salle.equipment.length > 1 ? 's' : ''}`}
        </Text>
        <Text fz="sm" mt={4}>
          <Text span fw={600} inherit>
            <Money value={salle.hourly_rate} />
          </Text>{' '}
          <Text span c="dimmed" inherit>
            / heure
          </Text>
        </Text>
      </Stack>
    </Link>
  )
}

function SearchPill({ query, onSearch }: { query: AvailabilityQuery | null; onSearch: (q: AvailabilityQuery) => void }) {
  const form = useForm<Values>({
    initialValues: {
      date: query?.date ?? today(),
      start_time: query?.start_time ?? '',
      end_time: query?.end_time ?? '',
      nb_people: query?.nb_people ?? 1,
    },
    validate: {
      date: isNotEmpty('Date requise'),
      // "HH:MM" strings compare correctly as text.
      start_time: (v) =>
        !v ? 'Arrivée requise' : v < OPENING_TIME || v >= CLOSING_TIME ? `Entre ${OPENING_TIME} et ${CLOSING_TIME}` : null,
      end_time: (v, values) =>
        !v
          ? 'Départ requis'
          : v > CLOSING_TIME
            ? `Au plus tard ${CLOSING_TIME}`
            : values.start_time && v <= values.start_time
              ? 'Après l’arrivée'
              : null,
      nb_people: (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 ? null : 'Au moins 1'),
    },
  })

  return (
    <form
      noValidate
      aria-label="Rechercher une salle"
      onSubmit={form.onSubmit((v) =>
        onSearch({ date: v.date!, start_time: v.start_time, end_time: v.end_time, nb_people: Number(v.nb_people) }),
      )}
    >
      <div className="calma-searchpill">
        <div className="calma-seg">
          <DatePickerInput label="Quand" minDate={today()} valueFormat="ddd D MMMM YYYY" {...form.getInputProps('date')} />
        </div>
        <div className="calma-seg">
          <TimePicker label="Arrivée" {...form.getInputProps('start_time')} />
        </div>
        <div className="calma-seg">
          <TimePicker label="Départ" {...form.getInputProps('end_time')} />
        </div>
        <div className="calma-seg">
          <NumberInput
            label="Personnes"
            min={1}
            max={10000}
            allowDecimal={false}
            allowNegative={false}
            hideControls
            {...form.getInputProps('nb_people')}
          />
        </div>
        <Button type="submit" size="md" h={48} px={20} leftSection={<IconSearch size={17} stroke={2} />}>
          Rechercher
        </Button>
      </div>
    </form>
  )
}

function TypeTabs({ value, onChange }: { value: string | null; onChange: (type: string | null) => void }) {
  const tabs: { value: string | null; label: string; icon: ComponentType<IconProps> }[] = [
    { value: null, label: 'Toutes', icon: IconLayoutGrid },
    ...Object.entries(SALLE_TYPE_LABELS).map(([v, label]) => ({ value: v, label, icon: TYPE_ICONS[v] })),
  ]
  return (
    <Group gap={32} role="group" aria-label="Type de salle" className="calma-typetabs">
      {tabs.map((t) => (
        <UnstyledButton
          key={t.label}
          className="calma-typetab"
          aria-pressed={value === t.value}
          onClick={() => onChange(t.value)}
        >
          <t.icon size={22} stroke={1.5} />
          <span>{t.label}</span>
        </UnstyledButton>
      ))}
    </Group>
  )
}

function GridSkeleton() {
  return (
    <SimpleGrid cols={4} spacing={28} verticalSpacing={40} aria-busy="true" aria-label="Chargement">
      {Array.from({ length: 8 }, (_, i) => (
        <Stack key={i} gap={8}>
          <Skeleton radius="lg" style={{ aspectRatio: '20 / 19', height: 'auto' }} />
          <Skeleton height={16} width="70%" />
          <Skeleton height={14} width="45%" />
        </Stack>
      ))}
    </SimpleGrid>
  )
}

export function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const query = readQuery(params)
  const type = params.get('type')
  const key = query ? carry(query) : 'today'

  // Searched: the rooms free for that slot. Not yet: every room plus today's busy slots.
  const rooms = useLoad<{ rooms: Salle[]; slots: DaySlots | null }>(
    async () =>
      query
        ? { rooms: await roomsApi.available(query), slots: null }
        : await Promise.all([roomsApi.list(), roomsApi.slots(today())]).then(([r, s]) => ({ rooms: r, slots: s })),
    [key],
  )

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) if (v === null) p.delete(k); else p.set(k, v)
    setParams(p)
  }

  const shown = (rooms.data?.rooms ?? []).filter((r) => !type || r.type === type)

  function chip(salle: Salle): Chip | undefined {
    if (query) return { label: `Libre de ${query.start_time} à ${query.end_time}`, color: 'var(--mantine-color-green-6)' }
    const slots = rooms.data?.slots
    if (!slots) return undefined
    const busy = slots.busy.filter((b) => b.salle_id === salle.id)
    return chipFor(roomStatus(busy, nowMinutes(), toMinutes(slots.opening_time), toMinutes(slots.closing_time)))
  }

  const count = `${shown.length} salle${shown.length > 1 ? 's' : ''}`
  const heading = query ? `${count} libre${shown.length > 1 ? 's' : ''}` : count
  const context = query
    ? `Le ${longDay(query.date)}, de ${query.start_time} à ${query.end_time}, pour ${query.nb_people} personne${query.nb_people > 1 ? 's' : ''}.`
    : 'Disponibilités en direct pour aujourd’hui. Indiquez un créneau pour voir les salles libres.'

  return (
    <Stack gap={36}>
      <Stack gap={28} align="center">
        <div style={{ width: '100%', maxWidth: 940 }}>
          <SearchPill
            key={key}
            query={query}
            onSearch={(q) =>
              update({ date: q.date, debut: q.start_time, fin: q.end_time, personnes: String(q.nb_people) })
            }
          />
        </div>
        <TypeTabs value={type} onChange={(t) => update({ type: t })} />
      </Stack>

      <Group justify="space-between" align="flex-end" style={{ borderTop: '1px solid var(--calma-border)', paddingTop: 28 }}>
        <Stack gap={4}>
          <Title order={2} aria-live="polite">
            {rooms.loading ? 'Recherche…' : heading}
          </Title>
          <Text c="dimmed">{context}</Text>
        </Stack>
        {query && (
          <Button
            variant="default"
            leftSection={<IconX size={15} />}
            onClick={() => update({ date: null, debut: null, fin: null, personnes: null })}
          >
            Effacer la recherche
          </Button>
        )}
      </Group>

      {rooms.loading ? (
        <GridSkeleton />
      ) : rooms.error ? (
        <ErrorState message={rooms.error} onRetry={rooms.reload} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={IconDoorOff}
          title={query ? 'Aucune salle libre sur ce créneau' : 'Aucune salle de ce type'}
          description={
            query
              ? 'Essayez un autre horaire, une autre date ou moins de personnes.'
              : 'Choisissez un autre type de salle.'
          }
        />
      ) : (
        <SimpleGrid cols={4} spacing={28} verticalSpacing={40} className="calma-rise">
          {shown.map((salle) => (
            <RoomCard key={salle.id} salle={salle} chip={chip(salle)} query={query} />
          ))}
        </SimpleGrid>
      )}
    </Stack>
  )
}
