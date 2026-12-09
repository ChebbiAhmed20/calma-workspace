// CW-16 / US 3.5 — the organizer adds participants by email (GET /clients/recherche).
import { ActionIcon, Group, Pill, Stack, Text, TextInput } from '@mantine/core'
import { IconUserPlus } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api'
import { fullName, reservationsApi, type Person } from '../../reservations'

type Props = {
  value: Person[]
  onChange: (people: Person[]) => void
  /** Participants allowed: the people count minus the organizer. */
  max: number
}

export function ParticipantPicker({ value, onChange, max }: Props) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const full = value.length >= max

  async function add(event?: FormEvent) {
    event?.preventDefault()
    const trimmed = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) return setError('Saisissez une adresse email valide')
    setBusy(true)
    setError(null)
    try {
      const person = await reservationsApi.findParticipant(trimmed)
      if (value.some((p) => p.id === person.id)) return setError('Déjà dans la liste')
      onChange([...value, person])
      setEmail('')
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'Participant introuvable' : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack gap={6}>
      {/* Not a <form>: it sits inside the booking card; Enter adds the email instead. */}
      <Group gap="xs" align="flex-start" wrap="nowrap">
        <TextInput
          label="Participants"
          description={`Comptes Calma de votre groupe (jusqu'à ${max}).`}
          placeholder="email@exemple.tn"
          type="email"
          value={email}
          disabled={full}
          onChange={(e) => {
            setEmail(e.currentTarget.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void add(e)
          }}
          error={error}
          style={{ flex: 1 }}
        />
        <ActionIcon
          aria-label="Ajouter le participant"
          size={36}
          mt={46}
          variant="light"
          onClick={() => void add()}
          loading={busy}
          disabled={full}
        >
          <IconUserPlus size={18} stroke={1.6} />
        </ActionIcon>
      </Group>
      {value.length > 0 && (
        <Pill.Group aria-label="Participants ajoutés">
          {value.map((p) => (
            <Pill
              key={p.id}
              withRemoveButton
              onRemove={() => onChange(value.filter((q) => q.id !== p.id))}
              removeButtonProps={{ 'aria-label': `Retirer ${fullName(p)}` }}
            >
              {fullName(p)}
            </Pill>
          ))}
        </Pill.Group>
      )}
      {full && (
        <Text fz="xs" c="dimmed">
          Le groupe est complet. Pour inviter plus de monde, augmentez le nombre de personnes.
        </Text>
      )}
    </Stack>
  )
}
