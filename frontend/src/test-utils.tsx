// Shared helpers for page tests: render the real App at a URL with a fake backend.
import { MantineProvider } from '@mantine/core'
import { DatesProvider } from '@mantine/dates'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, vi } from 'vitest'
import App from './App'
import { theme } from './theme'

export const CLIENT = {
  id: 3,
  first_name: 'Amira',
  last_name: 'Ben Salah',
  email: 'amira@example.com',
  phone: null,
  role: 'CLIENT',
  profil: 'STUDENT',
}
export const MANAGER = { ...CLIENT, id: 1, first_name: 'Sami', last_name: 'Trabelsi', email: 'manager@calma.tn', role: 'MANAGER', profil: null }

export const PROJECTOR = { id: 2, name: 'Projecteur' }
export const ATLAS = {
  id: 3,
  name: 'Salle Atlas',
  type: 'MEETING',
  capacity: 8,
  hourly_rate: '15.50',
  daily_rate: '100.00',
  photo_url: null,
  equipment: [PROJECTOR],
}

type Routes = Record<string, [number, unknown]>

const keyOf = (input: unknown, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace('/api/v1', '').split('?')[0]}`

/** Answers "METHOD /path" (query string ignored) with a fixed [status, body]. */
export function mockApi(routes: Routes) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const [status, body] = routes[keyOf(input, init)] ?? [404, { detail: 'Not Found' }]
    return new Response(status === 204 ? null : JSON.stringify(body), { status })
  })
}

/** The calls made to one route, as [url, init]. */
export function callsTo(spy: ReturnType<typeof mockApi>, key: string) {
  return spy.mock.calls.filter(([input, init]) => keyOf(input, init) === key)
}

export const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string)

/** `path` may carry router state: { pathname, state }. */
export function renderApp(
  path: string | { pathname: string; state: unknown },
  { token = 'tok' }: { token?: string | null } = {},
) {
  if (token) sessionStorage.setItem('calma.token', token)
  render(
    <MantineProvider theme={theme}>
      <DatesProvider settings={{ locale: 'fr' }}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </DatesProvider>
    </MantineProvider>,
  )
  return userEvent.setup()
}

type User = ReturnType<typeof userEvent.setup>

/** Mantine Select: options live in a portal (hidden to jsdom); look only in this field's list. */
export async function pick(user: User, field: HTMLElement, option: string) {
  await user.click(field)
  await vi.waitFor(() => expect(field).toHaveAttribute('aria-controls'))
  const list = document.getElementById(field.getAttribute('aria-controls')!)!
  await user.click(within(list).getByRole('option', { name: option, hidden: true }))
}

export const dialog = () => screen.findByRole('dialog')
