// CW-20 / US 4.4: the tracking agent sees the day's planning to know which rooms are taken.
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ATLAS, callsTo, CLIENT, mockApi, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

const AGENT = { ...CLIENT, id: 8, first_name: 'Sami', last_name: 'Trabelsi', role: 'TRACKING_AGENT', profil: null }
const BOOKING = {
  id: 11,
  salle_id: 3,
  purpose: 'MEETING',
  start_time: '13:00:00',
  end_time: '15:00:00',
  nb_people: 4,
  status: 'PENDING',
  organizer: { id: 4, first_name: 'Yasmine', last_name: 'Ben Salah' },
  participants: [{ id: 5, first_name: 'Sami', last_name: 'Gharbi' }],
  total_price: '36.00',
  created_at: '2030-01-07T18:12:00',
}
const CARTHAGE = { ...ATLAS, id: 4, name: 'Salle Carthage', type: 'TRAINING', capacity: 24 }
const PLAN = {
  date: '2030-01-09',
  opening_time: '08:00:00',
  closing_time: '20:00:00',
  rooms: [
    { ...ATLAS, occupied: true, reservations: [BOOKING] },
    { ...CARTHAGE, occupied: false, reservations: [] },
  ],
}
const ROUTES: Record<string, [number, unknown]> = {
  'GET /auth/me': [200, AGENT],
  'GET /planning/jour': [200, PLAN],
}

describe('Day planning', () => {
  it('shows each room occupied with its slots, or free', async () => {
    mockApi(ROUTES)
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Planning du jour' })).toBeInTheDocument()
    const atlas = await screen.findByRole('list', { name: 'Réservations de Salle Atlas' })
    expect(atlas).toHaveTextContent('Yasmine Ben Salah, 13:00 – 15:00, Paiement en attente')
    expect(screen.getByRole('list', { name: 'Réservations de Salle Carthage' })).toHaveTextContent('Libre toute la journée')
    expect(screen.getByText(/salle libre toute la journée/)).toBeInTheDocument()
  })

  it('opens a booking’s details, read-only', async () => {
    mockApi(ROUTES)
    const user = renderApp('/planning')

    const atlas = await screen.findByRole('list', { name: 'Réservations de Salle Atlas' })
    await user.click(within(atlas).getByRole('button', { name: /Yasmine Ben Salah/ }))
    const panel = await screen.findByRole('dialog')
    expect(panel).toHaveTextContent('13:00 – 15:00')
    expect(panel).toHaveTextContent('Sami Gharbi')
    expect(panel).toHaveTextContent('4 sur 8 places')
    expect(panel).toHaveTextContent('36,00 DT')
    expect(within(panel).queryByRole('button', { name: /Encaisser|Annuler/ })).not.toBeInTheDocument()
  })

  it('filters by room type and moves to the next day', async () => {
    const api = mockApi(ROUTES)
    const user = renderApp('/planning')
    await screen.findByRole('list', { name: 'Réservations de Salle Atlas' })

    await user.click(screen.getByRole('radio', { name: 'Formation' }))
    expect(screen.queryByRole('list', { name: 'Réservations de Salle Atlas' })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Réservations de Salle Carthage' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Jour suivant' }))
    await waitFor(() => expect(callsTo(api, 'GET /planning/jour')).toHaveLength(2))
  })

  it('is closed to the manager', async () => {
    mockApi({ 'GET /auth/me': [200, { ...AGENT, role: 'MANAGER' }], 'GET /tableau-de-bord': [500, {}], 'GET /salles': [200, []] })
    renderApp('/planning')
    expect(await screen.findByRole('link', { name: 'Tableau de bord', current: 'page' })).toBeInTheDocument()
  })
})
