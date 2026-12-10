// CW-19 / US 4.3: the payment agent generates the receipt of a paid booking (saved by the
// backend), shows it, prints it and hands it to the client.
import { Box, Button, Group, Stack, Text } from '@mantine/core'
import { IconPrinter } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useParams } from 'react-router-dom'
import { Logo } from '../../components/Logo'
import { PageHeader } from '../../components/PageHeader'
import { Money } from '../../components/RoomBits'
import { ErrorState, ListSkeleton } from '../../components/StateViews'
import { GROUP_PURPOSE_LABELS, PURPOSE_LABELS } from '../../labels'
import { METHOD_LABELS, receiptApi } from '../../payments'
import { useLoad } from '../../useLoad'

const PURPOSES: Record<string, string> = { ...PURPOSE_LABELS, ...GROUP_PURPOSE_LABELS }
const duration = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`

export function ReceiptPage() {
  const id = Number(useParams().id)
  const receipt = useLoad(() => receiptApi.generate(id), [id])
  const r = receipt.data

  return (
    <>
      <div className="calma-noprint">
        <PageHeader
          back={{ to: '/paiements', label: 'Paiements' }}
          title="Reçu de paiement"
          description={r ? `Reçu ${r.receipt_number} enregistré. Imprimez-le pour le remettre au client.` : undefined}
          actions={
            r && (
              <Button leftSection={<IconPrinter size={16} />} onClick={() => window.print()}>
                Imprimer
              </Button>
            )
          }
        />
      </div>
      {receipt.loading && <ListSkeleton rows={6} />}
      {receipt.error && <ErrorState message={receipt.error} onRetry={receipt.reload} />}
      {r && (
        <Box className="calma-receipt" aria-label={`Reçu ${r.receipt_number}`} role="document">
          <Group justify="space-between" align="flex-start">
            <Logo />
            <Stack gap={0} ta="right">
              <Text fz="sm" c="dimmed">
                Reçu de paiement
              </Text>
              <Text fw={600} fz="lg" className="calma-num">
                {r.receipt_number}
              </Text>
            </Stack>
          </Group>

          <dl className="calma-kv" style={{ marginTop: 32, gridTemplateColumns: '140px 1fr', fontSize: 15 }}>
            <dt>Client</dt>
            <dd>{r.client_name}</dd>
            <dt>Réservation</dt>
            <dd className="calma-num">
              n° {r.reservation_id}, {r.salle_name}
            </dd>
            <dt>Créneau</dt>
            <dd className="calma-num">
              {dayjs(r.reservation_date).locale('fr').format('dddd D MMMM YYYY')}, {r.start_time.slice(0, 5)} – {r.end_time.slice(0, 5)}
            </dd>
            <dt>Objet</dt>
            <dd>
              {PURPOSES[r.purpose] ?? r.purpose}, {r.nb_people} personne{r.nb_people > 1 ? 's' : ''}
            </dd>
          </dl>

          <Box mt={26} pt={12} style={{ borderTop: '1px solid var(--calma-border)' }}>
            <Group justify="space-between" py={6}>
              <Text>
                {r.billing_mode === 'DAILY' ? (
                  `Tarif journée, ${duration(r.minutes)}`
                ) : (
                  <>
                    <Money value={r.hourly_rate} /> × {duration(r.minutes)}
                  </>
                )}
              </Text>
              <Money value={r.amount} />
            </Group>
            <Group justify="space-between" pt={14} mt={8} style={{ borderTop: '1px solid var(--calma-border)' }}>
              <Text fw={600} fz="xl">
                Total payé
              </Text>
              <Text fw={600} fz="xl">
                <Money value={r.amount} />
              </Text>
            </Group>
          </Box>

          <dl className="calma-kv" style={{ marginTop: 20, gridTemplateColumns: '140px 1fr' }}>
            <dt>Mode</dt>
            <dd>{METHOD_LABELS[r.method]}</dd>
            <dt>Payé le</dt>
            <dd className="calma-num">{dayjs(r.paid_at).locale('fr').format('D MMMM YYYY, HH:mm')}</dd>
            <dt>Encaissé par</dt>
            <dd>{r.agent_name}</dd>
          </dl>
          <Text fz="xs" c="dimmed" mt={36}>
            Calma WorkSpace. Merci de votre visite.
          </Text>
        </Box>
      )}
    </>
  )
}
