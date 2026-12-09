// CW-18 / US 4.2: the payment agent collects a day's bookings at the desk. Recording the
// payment confirms the booking; a wrong amount or an already paid booking is refused.
import { Alert, Button, Group, Modal, SegmentedControl, Stack, Table, Text, TextInput } from '@mantine/core'
import { IconChevronLeft, IconChevronRight, IconReceipt, IconSearch } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api'
import { notifySuccess } from '../../components/notify'
import { PageHeader } from '../../components/PageHeader'
import { Money } from '../../components/RoomBits'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/StateViews'
import { GROUP_PURPOSE_LABELS, PURPOSE_LABELS } from '../../labels'
import { METHOD_LABELS, paymentsApi, type DeskReservation, type DeskScope, type PaymentMethod } from '../../payments'
import { fullName } from '../../reservations'
import { useLoad } from '../../useLoad'

const PURPOSES: Record<string, string> = { ...PURPOSE_LABELS, ...GROUP_PURPOSE_LABELS }
const hhmm = (t: string) => t.slice(0, 5)
const slot = (r: DeskReservation) => `${hhmm(r.start_time)} – ${hhmm(r.end_time)}`
const minutes = (r: DeskReservation) => dayjs(`2000-01-01 ${r.end_time}`).diff(dayjs(`2000-01-01 ${r.start_time}`), 'minute')
const duration = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`
const longDay = (iso: string) => {
  const text = dayjs(iso).locale('fr').format('dddd D MMMM')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** How the total was made: "18,00 DT × 2 h" or "Tarif journée". */
function PriceRule({ r }: { r: DeskReservation }) {
  return r.billing_mode === 'DAILY' ? (
    <>Tarif journée</>
  ) : (
    <>
      <Money value={r.hourly_rate} /> × {duration(minutes(r))}
    </>
  )
}

function CollectDialog({ r, onClose, onPaid }: { r: DeskReservation | null; onClose: () => void; onPaid: () => void }) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const valid = /^\d+([.,]\d{1,2})?$/.test(amount.trim())

  async function save() {
    if (!r) return
    if (!valid) return setError('Saisissez un montant, par exemple 36,00.')
    setBusy(true)
    setError(null)
    try {
      await paymentsApi.record({ reservation_id: r.id, amount: amount.trim().replace(',', '.'), method })
      notifySuccess(`Paiement enregistré : la réservation de ${fullName(r.organizer)} est confirmée.`)
      onPaid()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      opened={r !== null}
      onClose={onClose}
      title={
        r && (
          <Stack gap={0}>
            <Text fz="sm" c="dimmed">
              Réservation n° {r.id}
            </Text>
            <Text fw={600} fz="xl">
              Encaisser <Money value={r.total_price} />
            </Text>
          </Stack>
        )
      }
      onEnterTransitionEnd={() => r && setAmount(r.total_price.replace('.', ','))}
      onExitTransitionEnd={() => {
        setError(null)
        setMethod('CASH')
      }}
    >
      {r && (
        <Stack gap="md">
          <dl className="calma-kv">
            <dt>Client</dt>
            <dd>{fullName(r.organizer)}</dd>
            <dt>Salle</dt>
            <dd>{r.salle_name}</dd>
            <dt>Créneau</dt>
            <dd className="calma-num">
              {dayjs(r.reservation_date).locale('fr').format('ddd D MMM')}, {slot(r)}
            </dd>
            <dt>Calcul</dt>
            <dd>
              <PriceRule r={r} />
            </dd>
          </dl>
          <TextInput
            label="Montant reçu"
            rightSection={<Text fz="sm" c="dimmed">DT</Text>}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.currentTarget.value)}
            data-autofocus
          />
          <div>
            <Text fz="sm" fw={500} mb={6} id="method-label">
              Mode de paiement
            </Text>
            <SegmentedControl
              fullWidth
              aria-labelledby="method-label"
              value={method}
              onChange={(v) => setMethod(v as PaymentMethod)}
              data={Object.entries(METHOD_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </div>
          <Text fz="xs" c="dimmed">
            Le montant doit être égal au total de la réservation.
          </Text>
          {error && (
            <Alert color="red" variant="light" role="alert">
              {error}
            </Alert>
          )}
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={onClose} disabled={busy}>
              Annuler
            </Button>
            <Button onClick={() => void save()} loading={busy}>
              Enregistrer le paiement
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}

export function PaymentsPage() {
  const [date, setDate] = useState(() => dayjs().format('YYYY-MM-DD'))
  const [scope, setScope] = useState<DeskScope>('a-encaisser')
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<DeskReservation | null>(null)
  const list = useLoad(() => paymentsApi.reservations(date, scope), [date, scope])
  const shift = (days: number) => setDate(dayjs(date).add(days, 'day').format('YYYY-MM-DD'))

  const q = search.trim().toLowerCase().replace(/^#|^n°\s*/, '')
  const rows = (list.data ?? []).filter((r) => !q || String(r.id) === q || fullName(r.organizer).toLowerCase().includes(q))
  const paid = scope === 'payees'

  return (
    <>
      <PageHeader
        title="Paiements"
        description="Encaissez les réservations en attente. Le paiement confirme la réservation."
        actions={
          <TextInput
            w={320}
            aria-label="Rechercher"
            placeholder="Nom du client ou n° de réservation"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
          />
        }
      />

      <Group justify="space-between" mb="md">
        <SegmentedControl
          aria-label="Réservations"
          value={scope}
          onChange={(v) => setScope(v as DeskScope)}
          data={[
            { value: 'a-encaisser', label: 'À encaisser' },
            { value: 'payees', label: 'Payées' },
          ]}
        />
        <Group gap="xs">
          <Button variant="default" px={10} aria-label="Jour précédent" onClick={() => shift(-1)}>
            <IconChevronLeft size={16} />
          </Button>
          <Button variant="default" onClick={() => setDate(dayjs().format('YYYY-MM-DD'))}>
            Aujourd’hui
          </Button>
          <Button variant="default" px={10} aria-label="Jour suivant" onClick={() => shift(1)}>
            <IconChevronRight size={16} />
          </Button>
          <Text fw={600} fz="lg" ml={6} aria-live="polite">
            {longDay(date)}
          </Text>
        </Group>
      </Group>

      <div className="calma-panel">
        {list.loading && <ListSkeleton rows={4} />}
        {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {list.data && rows.length === 0 && (
          <EmptyState
            icon={IconReceipt}
            title={q ? 'Aucune réservation ne correspond' : paid ? 'Aucun paiement ce jour-là' : 'Rien à encaisser ce jour-là'}
            description={q ? 'Vérifiez le nom ou le numéro, ou changez de jour.' : 'Changez de jour avec les flèches.'}
          />
        )}
        {rows.length > 0 && (
          <Table verticalSpacing="sm" horizontalSpacing="md" aria-label={paid ? 'Réservations payées' : 'Réservations à encaisser'}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>N°</Table.Th>
                <Table.Th>Créneau</Table.Th>
                <Table.Th>Salle</Table.Th>
                <Table.Th>Client</Table.Th>
                <Table.Th>{paid ? 'Mode' : 'Calcul'}</Table.Th>
                <Table.Th ta="right">Montant</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td className="calma-num">{r.id}</Table.Td>
                  <Table.Td className="calma-num">{slot(r)}</Table.Td>
                  <Table.Td>{r.salle_name}</Table.Td>
                  <Table.Td>
                    <Text fz="sm">{fullName(r.organizer)}</Text>
                    <Text fz="xs" c="dimmed">
                      {PURPOSES[r.purpose] ?? r.purpose}, {r.nb_people} pers.
                    </Text>
                  </Table.Td>
                  <Table.Td fz="sm" c="gray.7">
                    {paid && r.payment ? METHOD_LABELS[r.payment.method] : <PriceRule r={r} />}
                  </Table.Td>
                  <Table.Td ta="right" fw={600}>
                    <Money value={r.total_price} />
                  </Table.Td>
                  <Table.Td ta="right">
                    {!paid && (
                      <Button variant="default" size="xs" onClick={() => setTarget(r)} aria-label={`Encaisser la réservation ${r.id}`}>
                        Encaisser
                      </Button>
                    )}
                    {paid && r.payment && (
                      <Button
                        component={Link}
                        to={`/paiements/${r.payment.id}/recu`}
                        variant="default"
                        size="xs"
                        aria-label={`Reçu de la réservation ${r.id}`}
                      >
                        {r.payment.receipt_number ? 'Voir le reçu' : 'Générer le reçu'}
                      </Button>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </div>

      <CollectDialog
        r={target}
        onClose={() => setTarget(null)}
        onPaid={() => {
          setTarget(null)
          list.reload()
        }}
      />
    </>
  )
}
