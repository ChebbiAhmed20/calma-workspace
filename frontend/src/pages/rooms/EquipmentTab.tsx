// Equipment catalogue (GET/POST/DELETE /equipment). The backend has no rename.
import { ActionIcon, Button, Group, Text, TextInput, Tooltip } from '@mantine/core'
import { IconPlus, IconPlug, IconTrash } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { notifySuccess } from '../../components/notify'
import { EmptyState } from '../../components/StateViews'
import { equipmentApi, type Equipment, type Salle } from '../../rooms'

type Props = { equipment: Equipment[]; salles: Salle[]; onChange: () => void }

export function EquipmentTab({ equipment, salles, onChange }: Props) {
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [target, setTarget] = useState<Equipment | null>(null) // kept after close: no flicker
  const [confirmOpen, setConfirmOpen] = useState(false)

  // Counted from the rooms already loaded; the backend has no per-equipment count.
  const usage = (id: number) => salles.filter((s) => s.equipment.some((e) => e.id === id)).length

  async function add(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError("Saisissez le nom de l’équipement")
    setAdding(true)
    setError(null)
    try {
      const created = await equipmentApi.create(trimmed)
      setName('')
      notifySuccess(`« ${created.name} » ajouté`)
      onChange()
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? 'Cet équipement existe déjà' : errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  const targetUsage = target ? usage(target.id) : 0

  return (
    <>
      <form onSubmit={add} noValidate>
        <Group align="flex-start" gap="xs" p="md" style={{ borderBottom: '1px solid var(--calma-border)' }}>
          <TextInput
            aria-label="Nouvel équipement"
            placeholder="Nouvel équipement, ex. Projecteur"
            maxLength={100}
            value={name}
            onChange={(e) => {
              setName(e.currentTarget.value)
              setError(null)
            }}
            error={error}
            style={{ flex: 1 }}
            maw={420}
          />
          <Button type="submit" variant="light" leftSection={<IconPlus size={16} />} loading={adding}>
            Ajouter
          </Button>
        </Group>
      </form>

      {equipment.length === 0 ? (
        <EmptyState
          icon={IconPlug}
          title="Aucun équipement"
          description="Ajoutez les équipements disponibles (projecteur, tableau blanc…) pour les associer aux salles."
        />
      ) : (
        <div role="list" aria-label="Équipements" className="calma-stagger">
          {equipment.map((e, i) => {
            const count = usage(e.id)
            return (
              <Group
                key={e.id}
                role="listitem"
                justify="space-between"
                px="md"
                py={10}
                style={{ borderTop: i ? '1px solid var(--calma-border)' : undefined, '--i': i }}
              >
                <div>
                  <Text fz="sm" fw={500}>
                    {e.name}
                  </Text>
                  <Text fz="xs" c="dimmed">
                    {count === 0 ? 'Utilisé dans aucune salle' : `Utilisé dans ${count} salle${count > 1 ? 's' : ''}`}
                  </Text>
                </div>
                <Tooltip label="Supprimer">
                  <ActionIcon
                    color="red"
                    aria-label={`Supprimer ${e.name}`}
                    onClick={() => {
                      setTarget(e)
                      setConfirmOpen(true)
                    }}
                  >
                    <IconTrash size={16} stroke={1.6} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        opened={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Supprimer l’équipement"
        confirmLabel="Supprimer"
        onConfirm={async () => {
          await equipmentApi.remove(target!.id)
          notifySuccess(`« ${target!.name} » supprimé`)
          onChange()
        }}
      >
        Supprimer « {target?.name} » du catalogue ?{' '}
        {targetUsage > 0
          ? `Il sera retiré de ${targetUsage} salle${targetUsage > 1 ? 's' : ''}.`
          : "Aucune salle ne l’utilise."}
      </ConfirmDialog>
    </>
  )
}
