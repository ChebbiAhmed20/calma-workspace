// Create / edit a room (POST and PUT /salles). Opened from the rooms list and the details page.
import {
  Alert,
  Button,
  Drawer,
  Group,
  MultiSelect,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { hasLength, isNotEmpty, useForm } from '@mantine/form'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api'
import { notifyError, notifySuccess } from '../../components/notify'
import { options, SALLE_TYPE_LABELS } from '../../labels'
import { roomsApi, type Equipment, type Salle } from '../../rooms'
import { PhotoField, type PhotoChoice } from './PhotoField'

type Values = {
  name: string
  type: string | null
  capacity: number | string
  hourly_rate: number | string
  daily_rate: number | string
  equipment_ids: string[]
}

const valuesOf = (salle: Salle | null): Values =>
  salle
    ? {
        name: salle.name,
        type: salle.type,
        capacity: salle.capacity,
        hourly_rate: salle.hourly_rate,
        daily_rate: salle.daily_rate,
        equipment_ids: salle.equipment.map((e) => String(e.id)),
      }
    : { name: '', type: null, capacity: '', hourly_rate: '', daily_rate: '', equipment_ids: [] }

const rate = (v: number | string) => (v !== '' && Number(v) >= 0 ? null : 'Tarif requis (0 ou plus)')

type Props = {
  opened: boolean
  onClose: () => void
  /** null = new room. Give the drawer a `key` per room so the form resets. */
  salle: Salle | null
  equipment: Equipment[]
  onSaved: (salle: Salle) => void
}

export function RoomDrawer({ opened, onClose, salle, equipment, onSaved }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [photo, setPhoto] = useState<PhotoChoice>({ file: null, removed: false })

  // Same rules as backend/app/rooms/schemas.py; the backend stays the real validator.
  const form = useForm<Values>({
    initialValues: valuesOf(salle),
    validate: {
      name: (v) => hasLength({ min: 1, max: 100 }, 'Nom requis (100 caractères max.)')(v.trim()),
      type: isNotEmpty('Choisissez un type'),
      capacity: (v, values) =>
        values.type === 'INDIVIDUAL' || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 10000)
          ? null
          : 'Capacité entre 1 et 10 000',
      hourly_rate: rate,
      daily_rate: rate,
    },
  })

  async function save(values: Values) {
    setError(null)
    const data = {
      name: values.name.trim(),
      type: values.type!,
      capacity: values.type === 'INDIVIDUAL' ? 1 : Number(values.capacity),
      hourly_rate: String(values.hourly_rate),
      daily_rate: String(values.daily_rate),
      equipment_ids: values.equipment_ids.map(Number),
    }
    try {
      let saved = salle ? await roomsApi.update(salle.id, data) : await roomsApi.create(data)
      notifySuccess(salle ? `« ${saved.name} » mise à jour` : `« ${saved.name} » créée`)
      // The photo goes once the room exists. The room is saved either way, so a failed
      // upload closes the drawer too and says so, instead of offering to create it twice.
      try {
        if (photo.file) saved = await roomsApi.uploadPhoto(saved.id, photo.file)
        else if (photo.removed && saved.photo_url) saved = await roomsApi.removePhoto(saved.id)
      } catch (err) {
        notifyError(`La photo de « ${saved.name} » n’a pas été enregistrée : ${errorMessage(err)}`)
      }
      onSaved(saved)
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) form.setFieldError('name', err.message)
      else setError(errorMessage(err))
    }
  }

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      size={460}
      title={
        <Text fw={600} fz="lg">
          {salle ? 'Modifier la salle' : 'Nouvelle salle'}
        </Text>
      }
    >
      <form onSubmit={form.onSubmit(save)} noValidate>
        <Stack gap="md">
          {error && (
            <Alert color="red" variant="light" role="alert">
              {error}
            </Alert>
          )}
          <TextInput label="Nom" placeholder="Salle Atlas" withAsterisk maxLength={100} {...form.getInputProps('name')} />
          <Select
            label="Type"
            placeholder="Choisir un type"
            withAsterisk
            data={options(SALLE_TYPE_LABELS)}
            allowDeselect={false}
            {...form.getInputProps('type')}
            onChange={(value) => {
              form.setFieldValue('type', value)
              if (value === 'INDIVIDUAL') form.setFieldValue('capacity', 1)
            }}
          />
          {form.values.type !== 'INDIVIDUAL' && (
            <NumberInput
              label="Capacité"
              description="Nombre maximum de personnes"
              withAsterisk
              min={1}
              max={10000}
              allowDecimal={false}
              allowNegative={false}
              {...form.getInputProps('capacity')}
            />
          )}
          <SimpleGrid cols={2} spacing="md">
            <NumberInput
              label="Tarif horaire"
              withAsterisk
              min={0}
              decimalScale={2}
              allowNegative={false}
              rightSection={<Text fz="xs" c="dimmed">DT</Text>}
              {...form.getInputProps('hourly_rate')}
            />
            <NumberInput
              label="Tarif journalier"
              withAsterisk
              min={0}
              decimalScale={2}
              allowNegative={false}
              rightSection={<Text fz="xs" c="dimmed">DT</Text>}
              {...form.getInputProps('daily_rate')}
            />
          </SimpleGrid>
          <PhotoField current={salle?.photo_url ?? null} value={photo} onChange={setPhoto} />
          <MultiSelect
            label="Équipements"
            description={
              equipment.length === 0
                ? "Aucun équipement dans le catalogue : ajoutez-en dans l’onglet Équipements."
                : undefined
            }
            placeholder={equipment.length ? 'Choisir des équipements' : undefined}
            data={equipment.map((e) => ({ value: String(e.id), label: e.name }))}
            searchable
            clearable
            nothingFoundMessage="Aucun équipement trouvé"
            disabled={equipment.length === 0}
            {...form.getInputProps('equipment_ids')}
          />
          <Group justify="flex-end" gap="xs" mt="sm">
            <Button variant="default" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" loading={form.submitting}>
              {salle ? 'Enregistrer' : 'Créer la salle'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Drawer>
  )
}
