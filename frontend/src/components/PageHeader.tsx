import { Anchor, Box, Group, Stack, Text, Title } from '@mantine/core'
import { IconChevronLeft } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Props = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
}

/** Top of every app page: optional back link, title, one-line description, main actions. */
export function PageHeader({ title, description, actions, back }: Props) {
  return (
    <Box mb="xl">
      {back && (
        <Anchor component={Link} to={back.to} c="dimmed" fz="sm" underline="never" mb={8} display="inline-flex" style={{ alignItems: 'center', gap: 2 }}>
          <IconChevronLeft size={15} stroke={1.8} />
          {back.label}
        </Anchor>
      )}
      <Group justify="space-between" align="flex-end" gap="md" wrap="wrap">
        <Stack gap={4} miw={0}>
          <Title order={1}>{title}</Title>
          {description && (
            <Text c="dimmed" fz="md">
              {description}
            </Text>
          )}
        </Stack>
        {actions && <Group gap="xs">{actions}</Group>}
      </Group>
    </Box>
  )
}
