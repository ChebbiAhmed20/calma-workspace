// CW-9 / US 2.1 — the manager keeps the room catalogue: rooms (tab 1) and equipment (tab 2).
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Menu,
  Select,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
} from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import {
  IconDoor,
  IconDots,
  IconEye,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
  IconPlug,
} from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { notifySuccess } from '../../components/notify'
import { PageHeader } from '../../components/PageHeader'
import { EquipmentList, Money, RoomPhoto, RoomTypeBadge } from '../../components/RoomBits'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/StateViews'
import { options, SALLE_TYPE_LABELS } from '../../labels'
import { equipmentApi, roomsApi, type Salle } from '../../rooms'
import { useLoad } from '../../useLoad'
import { EquipmentTab } from './EquipmentTab'
import { RoomDrawer } from './RoomDrawer'

const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function RoomsPage() {
  const navigate = useNavigate()
  const mobile = useMediaQuery('(max-width: 62em)') // tablet: six columns don't fit beside the sidebar
  const [params, setParams] = useSearchParams()
  const tab = params.get('onglet') === 'equipements' ? 'equipements' : 'salles'

  const rooms = useLoad(roomsApi.list)
  const equipment = useLoad(equipmentApi.list)

  const [query, setQuery] = useState('')
  const [type, setType] = useState<string | null>(null)

  // Drawer and dialog targets stay set after closing, so titles don't change mid-animation.
  const [editing, setEditing] = useState<Salle | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerKey, setDrawerKey] = useState(0)
  const [deleting, setDeleting] = useState<Salle | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  function openDrawer(salle: Salle | null) {
    setEditing(salle)
    setDrawerKey((k) => k + 1) // fresh form each time
    setDrawerOpen(true)
  }

  function askDelete(salle: Salle) {
    setDeleting(salle)
    setConfirmOpen(true)
  }

  const all = rooms.data ?? []
  const visible = all.filter(
    (s) => (!type || s.type === type) && (!query || normalize(s.name).includes(normalize(query))),
  )

  const actions = (s: Salle) => (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon aria-label={`Actions pour ${s.name}`} onClick={(e) => e.stopPropagation()}>
          <IconDots size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
        <Menu.Item leftSection={<IconEye size={15} />} onClick={() => navigate(`/salles/${s.id}`)}>
          Voir le détail
        </Menu.Item>
        <Menu.Item leftSection={<IconPencil size={15} />} onClick={() => openDrawer(s)}>
          Modifier
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<IconTrash size={15} />} onClick={() => askDelete(s)}>
          Supprimer
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )

  function roomsContent() {
    if (rooms.loading && !rooms.data) return <ListSkeleton />
    if (rooms.error) return <ErrorState message={rooms.error} onRetry={rooms.reload} />
    if (all.length === 0) {
      return (
        <EmptyState
          icon={IconDoor}
          title="Aucune salle pour le moment"
          description="Créez la première salle du centre : son type, sa capacité et ses tarifs."
          action={
            <Button leftSection={<IconPlus size={16} />} onClick={() => openDrawer(null)}>
              Nouvelle salle
            </Button>
          }
        />
      )
    }
    if (visible.length === 0) {
      return (
        <EmptyState
          icon={IconSearch}
          title="Aucune salle ne correspond"
          description="Modifiez la recherche ou le filtre de type."
          action={
            <Button variant="default" onClick={() => (setQuery(''), setType(null))}>
              Effacer les filtres
            </Button>
          }
        />
      )
    }
    if (mobile) {
      return (
        <div role="list" aria-label="Salles" className="calma-stagger">
          {visible.map((s, i) => (
            <Group
              key={s.id}
              role="listitem"
              className="calma-row-link"
              px="md"
              py="sm"
              wrap="nowrap"
              align="flex-start"
              style={{ borderTop: i ? '1px solid var(--calma-border)' : undefined, '--i': i }}
              onClick={() => navigate(`/salles/${s.id}`)}
            >
              <Stack gap={6} style={{ flex: 1 }} miw={0}>
                <Text fw={500} fz="sm" truncate>
                  {s.name}
                </Text>
                <Group gap={8}>
                  <RoomTypeBadge type={s.type} />
                  <Text fz="xs" c="dimmed">
                    {s.capacity} pers., <Money value={s.hourly_rate} unit="h" />
                  </Text>
                </Group>
              </Stack>
              {actions(s)}
            </Group>
          ))}
        </div>
      )
    }
    return (
      <Table highlightOnHover={false}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Nom</Table.Th>
            <Table.Th>Type</Table.Th>
            <Table.Th ta="right">Capacité</Table.Th>
            <Table.Th ta="right">Tarif / heure</Table.Th>
            <Table.Th ta="right">Tarif / jour</Table.Th>
            <Table.Th>Équipements</Table.Th>
            <Table.Th w={48} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody className="calma-stagger">
          {visible.map((s, i) => (
            <Table.Tr
              key={s.id}
              className="calma-row-link"
              style={{ '--i': i }}
              onClick={() => navigate(`/salles/${s.id}`)}
            >
              <Table.Td fw={500}>
                <Group gap={14} wrap="nowrap">
                  <RoomPhoto salle={s} style={{ width: 56, height: 42, borderRadius: 8, flex: 'none' }} />
                  {s.name}
                </Group>
              </Table.Td>
              <Table.Td>
                <RoomTypeBadge type={s.type} />
              </Table.Td>
              <Table.Td ta="right">
                <span className="calma-num">{s.capacity}</span>
              </Table.Td>
              <Table.Td ta="right">
                <Money value={s.hourly_rate} />
              </Table.Td>
              <Table.Td ta="right">
                <Money value={s.daily_rate} />
              </Table.Td>
              <Table.Td>
                <EquipmentList items={s.equipment} />
              </Table.Td>
              <Table.Td>{actions(s)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    )
  }

  const count = (n: number | undefined) =>
    n === undefined ? null : (
      <Badge size="sm" color="gray" variant="light" ml={2}>
        {n}
      </Badge>
    )

  return (
    <>
      <PageHeader
        title="Salles"
        description="Le catalogue des salles du centre et de leurs équipements."
        actions={
          tab === 'salles' && (
            <Button leftSection={<IconPlus size={16} />} onClick={() => openDrawer(null)}>
              Nouvelle salle
            </Button>
          )
        }
      />

      <Tabs
        value={tab}
        onChange={(v) => setParams(v === 'equipements' ? { onglet: 'equipements' } : {}, { replace: true })}
        keepMounted={false}
      >
        <Tabs.List mb="md">
          <Tabs.Tab value="salles" leftSection={<IconDoor size={16} stroke={1.6} />} rightSection={count(rooms.data?.length)}>
            Salles
          </Tabs.Tab>
          <Tabs.Tab value="equipements" leftSection={<IconPlug size={16} stroke={1.6} />} rightSection={count(equipment.data?.length)}>
            Équipements
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="salles">
          <div className="calma-panel">
            {all.length > 0 && !rooms.error && (
              <Group gap="xs" p="md" style={{ borderBottom: '1px solid var(--calma-border)' }}>
                <TextInput
                  aria-label="Rechercher une salle"
                  placeholder="Rechercher par nom"
                  leftSection={<IconSearch size={15} />}
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                  style={{ flex: 1 }}
                  maw={320}
                />
                <Select
                  aria-label="Filtrer par type"
                  placeholder="Tous les types"
                  data={options(SALLE_TYPE_LABELS)}
                  value={type}
                  onChange={setType}
                  clearable
                  w={180}
                />
              </Group>
            )}
            {roomsContent()}
          </div>
        </Tabs.Panel>

        <Tabs.Panel value="equipements">
          <div className="calma-panel">
            {equipment.loading && !equipment.data ? (
              <ListSkeleton />
            ) : equipment.error ? (
              <ErrorState message={equipment.error} onRetry={equipment.reload} />
            ) : (
              <EquipmentTab
                equipment={equipment.data ?? []}
                salles={all}
                onChange={() => {
                  equipment.reload()
                  rooms.reload() // a deleted item disappears from rooms too
                }}
              />
            )}
          </div>
        </Tabs.Panel>
      </Tabs>

      <RoomDrawer
        key={drawerKey}
        opened={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        salle={editing}
        equipment={equipment.data ?? []}
        onSaved={rooms.reload}
      />

      <ConfirmDialog
        opened={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Supprimer la salle"
        confirmLabel="Supprimer la salle"
        onConfirm={async () => {
          await roomsApi.remove(deleting!.id)
          notifySuccess(`« ${deleting!.name} » supprimée`)
          rooms.reload()
        }}
      >
        Supprimer définitivement « {deleting?.name} » ? Une salle qui a des réservations ne peut pas
        être supprimée.
      </ConfirmDialog>
    </>
  )
}
