import { Anchor, Box, Center, Stack, Text, Title } from '@mantine/core'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LogoMark } from '../../components/Logo'

/** Login, sign-up and verification: one calm centred column on white. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <Center mih="100vh" px="lg" py={56}>
      <Box w="100%" maw={420} className="calma-rise">
        <Stack gap={18} align="center" ta="center" mb={32}>
          <Link to="/" aria-label="Calma, accueil">
            <LogoMark size={44} />
          </Link>
          <Stack gap={6}>
            <Title order={1} fz={30}>
              {title}
            </Title>
            <Text c="dimmed">{subtitle}</Text>
          </Stack>
        </Stack>
        {children}
        <Text ta="center" mt="xl" fz="sm">
          <Anchor component={Link} to="/" c="dimmed" underline="hover">
            ← Retour à l’accueil
          </Anchor>
        </Text>
      </Box>
    </Center>
  )
}
