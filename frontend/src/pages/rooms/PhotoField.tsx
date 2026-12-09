// Room photo in the drawer: pick an image file, see it, or remove the current one.
// The file is only sent when the drawer is saved (RoomDrawer), after the room itself.
import { Box, Button, FileButton, Group, Stack, Text } from '@mantine/core'
import { IconPhoto, IconTrash, IconUpload } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '../../rooms'

/** A new file to upload, or the current photo to remove (both empty: no change). */
export type PhotoChoice = { file: File | null; removed: boolean }

type Props = { current: string | null; value: PhotoChoice; onChange: (choice: PhotoChoice) => void }

export function PhotoField({ current, value, onChange }: Props) {
  const [error, setError] = useState<string | null>(null)
  // A local preview of the picked file, released when it changes.
  const preview = useMemo(() => (value.file ? URL.createObjectURL(value.file) : null), [value.file])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const shown = preview ?? (value.removed ? null : current)

  function pick(file: File | null) {
    if (!file) return
    // Same rules as the backend, so the manager hears about it before saving.
    if (!PHOTO_TYPES.includes(file.type)) return setError('Choisissez une image JPEG, PNG ou WebP.')
    if (file.size > PHOTO_MAX_BYTES) return setError('La photo dépasse 5 Mo.')
    setError(null)
    onChange({ file, removed: false })
  }

  return (
    <Stack gap={6}>
      <Text fz="sm" fw={500}>
        Photo
      </Text>
      <Group gap="md" wrap="nowrap" align="center">
        <Box
          w={132}
          h={96}
          style={{
            flex: 'none',
            borderRadius: 'var(--mantine-radius-md)',
            overflow: 'hidden',
            background: 'var(--calma-mist)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {shown ? (
            <img src={shown} alt="Photo de la salle" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <IconPhoto size={28} stroke={1.3} color="var(--mantine-color-gray-5)" aria-hidden="true" />
          )}
        </Box>
        <Stack gap={6} align="flex-start">
          <FileButton onChange={pick} accept={PHOTO_TYPES.join(',')}>
            {(props) => (
              <Button {...props} variant="default" size="xs" leftSection={<IconUpload size={14} />}>
                {shown ? 'Changer l’image' : 'Choisir une image'}
              </Button>
            )}
          </FileButton>
          {shown && (
            <Button
              variant="subtle"
              color="red"
              size="xs"
              leftSection={<IconTrash size={14} />}
              onClick={() => {
                setError(null)
                onChange({ file: null, removed: true })
              }}
            >
              Retirer la photo
            </Button>
          )}
          <Text fz="xs" c="dimmed">
            JPEG, PNG ou WebP, 5 Mo au plus.
          </Text>
        </Stack>
      </Group>
      {error && (
        <Text fz="xs" c="red.7" role="alert">
          {error}
        </Text>
      )}
    </Stack>
  )
}
