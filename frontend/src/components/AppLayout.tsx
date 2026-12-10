// Application shell: a white top bar (logo, role-based navigation, account menu) above the page.
import { Avatar, Box, Group, Menu, Text, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconLogout } from '@tabler/icons-react'
import { startTransition } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { ROLE_LABELS } from '../labels'
import { Logo } from './Logo'

type NavItem = { to: string; label: string; roles: string[] }

// Add pages here with the roles allowed to see them.
const NAV: NavItem[] = [
  { to: '/explorer', label: 'Explorer', roles: ['CLIENT'] },
  { to: '/mes-reservations', label: 'Mes réservations', roles: ['CLIENT'] },
  { to: '/tableau-de-bord', label: 'Tableau de bord', roles: ['MANAGER'] },
  { to: '/salles', label: 'Salles', roles: ['MANAGER'] },
  { to: '/paiements', label: 'Paiements', roles: ['PAYMENT_AGENT'] },
  { to: '/planning', label: 'Planning du jour', roles: ['TRACKING_AGENT'] },
]

function AccountMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) return null
  const initials = `${user.first_name[0] ?? ''}${user.last_name[0] ?? ''}`.toUpperCase()

  return (
    <Menu position="bottom-end" width={240}>
      <Menu.Target>
        <UnstyledButton aria-label="Mon compte" className="calma-navlink" style={{ paddingLeft: 6, gap: 10 }}>
          <Avatar radius="xl" size={30} color="dark" variant="filled" fz={12}>
            {initials}
          </Avatar>
          <Text fz="sm" fw={500} c="gray.9">
            {user.first_name}
          </Text>
          <IconChevronDown size={15} stroke={1.8} />
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Box px="sm" py={8}>
          <Text fz="sm" fw={600} truncate>
            {user.first_name} {user.last_name}
          </Text>
          <Text fz="xs" c="dimmed" truncate>
            {user.email}
          </Text>
          <Text fz="xs" c="dimmed">
            {ROLE_LABELS[user.role] ?? user.role}
          </Text>
        </Box>
        <Menu.Divider />
        <Menu.Item
          leftSection={<IconLogout size={16} stroke={1.6} />}
          onClick={() =>
            // One transition with the router's: otherwise the protected page redraws logged out
            // first, records itself as "from", and the next login is sent back to it.
            startTransition(() => {
              logout()
              navigate('/login', { replace: true })
            })
          }
        >
          Se déconnecter
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}

export function AppLayout() {
  const { user } = useAuth()
  const items = NAV.filter((item) => user && item.roles.includes(user.role))

  return (
    <Box mih="100vh">
      <header className="calma-topbar">
        <Group maw={1280} mx="auto" px={40} h={72} justify="space-between" wrap="nowrap">
          <Link to="/" aria-label="Calma, accueil" style={{ textDecoration: 'none' }}>
            <Logo />
          </Link>
          <nav aria-label="Navigation principale">
            <Group gap={4}>
              {items.map((item) => (
                <NavLink
                  key={item.label}
                  to={item.to}
                  className="calma-navlink"
                >
                  {item.label}
                </NavLink>
              ))}
            </Group>
          </nav>
          <AccountMenu />
        </Group>
      </header>
      <Box component="main" maw={1280} mx="auto" px={40} pt={36} pb={80}>
        <Outlet />
      </Box>
    </Box>
  )
}
