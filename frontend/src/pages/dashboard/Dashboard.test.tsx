// The manager's dashboard: today's figures, room-by-room timeline, next arrivals, week.
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATLAS, CLIENT, MANAGER, mockApi, renderApp } from '../../test-utils'

const CARTHAGE = { ...ATLAS, id: 4, name: 'Salle Carthage', type: 'GROUP' }
const person = (first_name: string) => ({ id: 9, first_name, last_name: 'Ben Salah' })
const booking = (id: number, salle_id: number, start: string, end: string, status: string, first: string) => ({
  id,
  salle_id,
  purpose: 'MEETING',
  start_time: `${start}:00`,
  end_time: `${end}:00`,
  nb_people: 4,
  status,
  organizer: person(first),
})
const TODAY = {
  date: '2030-01-09',
  opening_time: '08:00:00',
  closing_time: '20:00:00',
  reservations: [
    booking(1, 3, '09:00', '11:00', 'CONFIRMED', 'Sami'),
    booking(2, 3, '13:00', '15:00', 'PENDING', 'Yasmine'),
  ],
  week: ['07', '08', '09', '10', '11', '12', '13'].map((d, i) => ({
    date: `2030-01-${d}`,
    booked_minutes: i === 2 ? 240 : 0,
  })),
}
const ROUTES: Record<string, [number, unknown]> = {
  'GET /auth/me': [200, MANAGER],
  'GET /salles': [200, [ATLAS, CARTHAGE]],
  'GET /tableau-de-bord': [200, TODAY],
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2030, 0, 9, 10, 0)) // Wednesday, 10:00
})
afterEach(() => {
  vi.useRealTimers()
  sessionStorage.clear()
})

describe('Manager dashboard', () => {
  it('is the manager’s home, with Tableau de bord in the menu', async () => {
    mockApi(ROUTES)
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Mercredi 9 janvier' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).queryByRole('link', { name: 'Disponibilités' })).not.toBeInTheDocument()
  })

  it('shows today’s figures at the current time', async () => {
    mockApi(ROUTES)
    renderApp('/tableau-de-bord')
    // 4 h booked over 2 rooms x 12 h.
    const occupancy = (await screen.findByText('Occupation aujourd’hui')).parentElement!
    expect(occupancy).toHaveTextContent('17 %')
    expect(screen.getByText('4 h réservées sur 24 h ouvertes')).toBeInTheDocument()
    expect(screen.getByText('0 terminée, 1 en cours, 1 à venir')).toBeInTheDocument()
    expect(screen.getByText('Salle Atlas est occupée')).toBeInTheDocument()
    expect(screen.getByText('Pour des réservations d’aujourd’hui')).toBeInTheDocument()
  })

  it('draws each room’s reservations, and says when a room is free', async () => {
    mockApi(ROUTES)
    renderApp('/tableau-de-bord')
    const atlas = await screen.findByRole('list', { name: 'Réservations de Salle Atlas' })
    expect(within(atlas).getByText('Yasmine Ben Salah, 13:00 – 15:00, Paiement en attente')).toBeInTheDocument()
    expect(within(atlas).getByText('Sami Ben Salah, 09:00 – 11:00, Confirmée')).toBeInTheDocument()
    const carthage = screen.getByRole('list', { name: 'Réservations de Salle Carthage' })
    expect(within(carthage).getByText('Libre toute la journée')).toBeInTheDocument()
  })

  it('lists the next arrivals and the week', async () => {
    mockApi(ROUTES)
    renderApp('/tableau-de-bord')
    const next = (await screen.findByRole('heading', { name: 'Prochaines arrivées' })).closest('section')!
    expect(within(next).getByText('13:00')).toBeInTheDocument()
    expect(within(next).getByText('Yasmine Ben Salah')).toBeInTheDocument()
    expect(within(next).queryByText('Sami Ben Salah')).not.toBeInTheDocument()
    const week = screen.getByRole('heading', { name: 'Cette semaine' }).closest('section')!
    expect(within(week).getAllByRole('listitem')).toHaveLength(7)
    expect(within(week).getByText('mer.').closest('li')).toHaveAttribute('aria-current', 'date')
  })

  it('invites to create a room when there is none', async () => {
    mockApi({ ...ROUTES, 'GET /salles': [200, []] })
    renderApp('/tableau-de-bord')
    expect(await screen.findByText('Aucune salle pour le moment')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Créer une salle' })).toHaveAttribute('href', '/salles')
  })

  it('is for the manager only', async () => {
    mockApi({ ...ROUTES, 'GET /auth/me': [200, CLIENT] })
    renderApp('/tableau-de-bord')
    expect(await screen.findByRole('link', { name: 'Explorer' })).toBeInTheDocument()
    expect(screen.queryByText('Prochaines arrivées')).not.toBeInTheDocument()
  })
})
