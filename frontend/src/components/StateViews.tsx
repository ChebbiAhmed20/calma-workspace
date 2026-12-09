// Loading, empty and error states, so every list and page handles them the same way.
import { Button, Center, Skeleton, Stack, Text, ThemeIcon } from '@mantine/core'
import { IconAlertTriangle, IconRefresh, type IconProps } from '@tabler/icons-react'
import type { ComponentType, ReactNode } from 'react'

type EmptyProps = {
  icon: ComponentType<IconProps>
  title: string
  description?: ReactNode
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyProps) {
  return (
    <Center py={56} px="md" className="calma-rise">
      <Stack align="center" gap={6} maw={380} ta="center">
        <ThemeIcon size={44} radius="xl" variant="light" color="gray" mb={6}>
          <Icon size={22} stroke={1.6} />
        </ThemeIcon>
        <Text fw={600}>{title}</Text>
        {description && (
          <Text c="dimmed" fz="sm">
            {description}
          </Text>
        )}
        {action && <div style={{ marginTop: 10 }}>{action}</div>}
      </Stack>
    </Center>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Center py={56} px="md" role="alert">
      <Stack align="center" gap={6} maw={420} ta="center">
        <ThemeIcon size={44} radius="xl" variant="light" color="red" mb={6}>
          <IconAlertTriangle size={22} stroke={1.6} />
        </ThemeIcon>
        <Text fw={600}>Le chargement a échoué</Text>
        <Text c="dimmed" fz="sm">
          {message}
        </Text>
        {onRetry && (
          <Button variant="default" size="xs" mt={10} leftSection={<IconRefresh size={14} />} onClick={onRetry}>
            Réessayer
          </Button>
        )}
      </Stack>
    </Center>
  )
}

/** Placeholder rows while a list loads. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Stack gap={0} aria-busy="true" aria-label="Chargement">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={18} radius="sm" my={15} mx="md" width={`${90 - i * 9}%`} />
      ))}
    </Stack>
  )
}
