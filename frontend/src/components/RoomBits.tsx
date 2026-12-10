// Small presentational pieces shared by the Explorer, room, bookings and manager pages.
import { Badge, Group, Text, Tooltip } from '@mantine/core'
import { IconUsersGroup } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { SALLE_TYPE_LABELS } from '../labels'
import { TYPE_ICONS } from '../roomIcons'
import type { Equipment, Salle } from '../rooms'

/** The room's photo, or a quiet placeholder with its type icon when it has none. */
export function RoomPhoto({ salle, style }: { salle: Pick<Salle, 'name' | 'type' | 'photo_url'>; style?: CSSProperties }) {
  const Icon = TYPE_ICONS[salle.type] ?? IconUsersGroup
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="calma-photo" style={style}>
      {salle.photo_url ? (
        <img
          src={salle.photo_url}
          alt={salle.name}
          loading="lazy"
          decoding="async"
          data-loaded={loaded || undefined}
          onLoad={() => setLoaded(true)}
        />
      ) : (
        <div
          role="img"
          aria-label={`${salle.name}, sans photo`}
          style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--mantine-color-gray-4)' }}
        >
          <Icon stroke={1.3} style={{ width: '30%', height: 'auto', maxWidth: 44 }} />
        </div>
      )}
    </div>
  )
}

export function RoomTypeBadge({ type }: { type: string }) {
  const Icon = TYPE_ICONS[type] ?? IconUsersGroup
  return (
    <Badge color="gray" c="gray.8" leftSection={<Icon size={13} stroke={1.8} />}>
      {SALLE_TYPE_LABELS[type] ?? type}
    </Badge>
  )
}

const money = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "15.50" → "15,50 DT" (display only; values stay exact strings everywhere else). */
export function Money({ value, unit }: { value: string | number; unit?: string }) {
  return (
    <span className="calma-num">
      {money.format(Number(value))} DT
      {unit && (
        <Text span c="dimmed" fz="xs" ff="text">
          {' '}
          / {unit}
        </Text>
      )}
    </span>
  )
}

export function EquipmentList({ items, max = 3 }: { items: Equipment[]; max?: number }) {
  if (items.length === 0) {
    return (
      <Text span c="dimmed" fz="sm">
        Aucun
      </Text>
    )
  }
  const shown = items.slice(0, max)
  const rest = items.slice(max)
  return (
    <Group gap={4} wrap="wrap">
      {shown.map((e) => (
        <Badge key={e.id} color="gray" c="gray.8" size="md">
          {e.name}
        </Badge>
      ))}
      {rest.length > 0 && (
        <Tooltip label={rest.map((e) => e.name).join(', ')}>
          <Badge color="gray" variant="outline" size="md">
            +{rest.length}
          </Badge>
        </Tooltip>
      )}
    </Group>
  )
}
