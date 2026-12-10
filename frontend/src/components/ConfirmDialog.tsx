import { Alert, Button, Group, Modal, Text } from '@mantine/core'
import { useState, type ReactNode } from 'react'
import { errorMessage } from '../api'

type Props = {
  opened: boolean
  onClose: () => void
  title: string
  children: ReactNode
  confirmLabel: string
  /** The dismiss button; "Annuler" by default (rename it when the action itself cancels). */
  cancelLabel?: string
  /** Throwing keeps the dialog open and shows the error inside it. */
  onConfirm: () => Promise<void>
}

/**
 * Confirmation for destructive actions. Callers keep the target in state after closing,
 * so the text does not change while the dialog fades out.
 */
export function ConfirmDialog({
  opened,
  onClose,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Annuler',
  onConfirm,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={600}>{title}</Text>}
      size="sm"
      onExitTransitionEnd={() => setError(null)}
    >
      <Text fz="sm" c="gray.7">
        {children}
      </Text>
      {error && (
        <Alert color="red" variant="light" mt="md" role="alert">
          {error}
        </Alert>
      )}
      <Group justify="flex-end" mt="lg" gap="xs">
        <Button variant="default" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button color="red" onClick={() => void confirm()} loading={busy}>
          {confirmLabel}
        </Button>
      </Group>
    </Modal>
  )
}
