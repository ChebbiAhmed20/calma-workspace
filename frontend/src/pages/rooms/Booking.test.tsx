// CW-12 / US 3.1 — a client books a room from its page. CW-13 / US 3.2 — a slot taken meanwhile (409).
// CW-15 / US 3.4 — capacity. CW-16 / US 3.5 — participant accounts found by email.
// CW-17 / US 4.1 — the exact price, from the server, before confirming.
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ATLAS, bodyOf, callsTo, CLIENT, MANAGER, mockApi, pick, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

const DAY = (busy: unknown[] = []) => ({
  date: '2030-01-10',
  opening_time: '08:00:00',
  closing_time: '20:00:00',
  buffer_minutes: 15,
  busy,
})
const ROUTES: Record<string, [number, unknown]> = {
  'GET /auth/me': [200, CLIENT],
  'GET /salles/3': [200, ATLAS],
  'GET /salles/creneaux': [200, DAY()],
  'GET /salles': [200, [ATLAS]],
  'GET /reservations/mine': [200, []],
}
const BOOKED = {
  id: 9,
  salle_id: 3,
  purpose: 'MEETING',
  reservation_date: '2030-01-10',
  start_time: '09:07:00',
  end_time: '10:52:00',
  nb_people: 4,
  billing_mode: 'HOURLY',
  total_price: '23.25',
  status: 'PENDING',
}
const PRICE = {
  billing_mode: 'HOURLY',
  total_price: '23.25',
  minutes: 90,
  hourly_rate: '15.50',
  daily_rate: '100.00',
  hours_price: '23.25',
}
const page = (people = 4, start = '09:07', end = '10:52') =>
  `/salles/3?date=2030-01-10&debut=${start}&fin=${end}&personnes=${people}`

describe('Booking a room', () => {
  it('sends the slot, people and purpose, then shows the booking', async () => {
    const api = mockApi({ ...ROUTES, 'POST /reservations': [201, BOOKED] })
    const user = renderApp(page())

    await pick(user, await screen.findByRole('combobox', { name: 'Objet' }), 'Réunion')
    await user.click(screen.getByRole('button', { name: 'Réserver Salle Atlas' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Salle Atlas est réservée pour vous')
    expect(bodyOf(callsTo(api, 'POST /reservations')[0])).toEqual({
      salle_id: 3,
      reservation_date: '2030-01-10',
      start_time: '09:07',
      end_time: '10:52',
      purpose: 'MEETING',
      nb_people: 4,
      participant_ids: [],
    })
  })

  it('shows the exact price computed by the server for the slot', async () => {
    const api = mockApi({ ...ROUTES, 'GET /reservations/prix': [200, PRICE] })
    renderApp(page(1, '09:00', '10:30'))

    const price = await screen.findByRole('group', { name: 'Prix' })
    expect(price).toHaveTextContent('15,50 DT × 1 h 30')
    expect(price).toHaveTextContent('Total23,25 DT')
    const [url] = callsTo(api, 'GET /reservations/prix')[0]
    expect(String(url)).toContain('salle_id=3&reservation_date=2030-01-10&start_time=09%3A00&end_time=10%3A30')
  })

  it('says when the daily rate is cheaper than the hours', async () => {
    mockApi({
      ...ROUTES,
      'GET /reservations/prix': [200, { ...PRICE, billing_mode: 'DAILY', total_price: '100.00', minutes: 570, hours_price: '147.25' }],
    })
    renderApp(page(1, '08:30', '18:00'))

    const price = await screen.findByRole('group', { name: 'Prix' })
    expect(price).toHaveTextContent('Tarif journée, 9 h 30')
    expect(price).toHaveTextContent('Total100,00 DT')
    expect(within(price).getByText(/moins cher que/)).toHaveTextContent('147,25 DT')
  })

  it('asks no price while the slot is invalid', async () => {
    const api = mockApi({ ...ROUTES, 'GET /reservations/prix': [200, PRICE] })
    renderApp(page(1, '10:00', '09:00'))
    await screen.findByRole('button', { name: 'Réserver Salle Atlas' })
    expect(callsTo(api, 'GET /reservations/prix')).toHaveLength(0)
    expect(screen.queryByRole('group', { name: 'Prix' })).not.toBeInTheDocument()
  })

  it('says why a slot cannot be booked before calling the API', async () => {
    const api = mockApi({ ...ROUTES, 'GET /salles/creneaux': [200, DAY([{ salle_id: 3, start_time: '10:00:00', end_time: '11:00:00' }])] })
    const user = renderApp(page(2, '10:30', '12:00'))

    expect(await screen.findByRole('alert')).toHaveTextContent('La salle est déjà réservée sur ce créneau.')
    await user.click(screen.getByRole('button', { name: 'Réserver Salle Atlas' }))
    expect(callsTo(api, 'POST /reservations')).toHaveLength(0)
  })

  it('refuses more people than the room holds', async () => {
    mockApi(ROUTES)
    renderApp(page(9))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cette salle accueille 8 personnes au plus.')
  })

  it('says when someone else booked the slot meanwhile, and reloads the day', async () => {
    const api = mockApi({ ...ROUTES, 'POST /reservations': [409, { detail: 'Cette salle est déjà réservée sur ce créneau.' }] })
    const user = renderApp(page())

    await user.click(await screen.findByRole('button', { name: 'Réserver Salle Atlas' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Cette salle est déjà réservée sur ce créneau.')
    await waitFor(() => expect(callsTo(api, 'GET /salles/creneaux')).toHaveLength(2))
  })

  it('offers group purposes only when more than one person comes', async () => {
    mockApi(ROUTES)
    const user = renderApp(page(1))
    const purpose = await screen.findByRole('combobox', { name: 'Objet' })
    await user.click(purpose)
    const list = document.getElementById(purpose.getAttribute('aria-controls')!)!
    const choices = [...list.querySelectorAll('[role="option"]')].map((o) => o.textContent)
    expect(choices).toEqual(['Révision personnelle', 'Travail personnel'])
  })

  it('adds participants found by email to a group booking', async () => {
    const SAMI = { id: 11, first_name: 'Sami', last_name: 'Gharbi' }
    const api = mockApi({ ...ROUTES, 'GET /clients/recherche': [200, SAMI], 'POST /reservations': [201, BOOKED] })
    const user = renderApp(page(3))

    await user.type(await screen.findByRole('textbox', { name: /Participants/ }), 'sami@calma.tn{Enter}')
    expect(await screen.findByText('Sami Gharbi')).toBeInTheDocument()
    expect(String(callsTo(api, 'GET /clients/recherche')[0][0])).toContain('email=sami%40calma.tn')

    // Same person twice is refused in the list itself.
    await user.type(screen.getByRole('textbox', { name: /Participants/ }), 'sami@calma.tn')
    await user.click(screen.getByRole('button', { name: 'Ajouter le participant' }))
    expect(await screen.findByText('Déjà dans la liste')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Réserver Salle Atlas' }))
    await waitFor(() => expect(callsTo(api, 'POST /reservations')).toHaveLength(1))
    expect(bodyOf(callsTo(api, 'POST /reservations')[0]).participant_ids).toEqual([11])
  })

  it('says when a participant email has no account', async () => {
    mockApi({ ...ROUTES, 'GET /clients/recherche': [404, { detail: 'Participant introuvable.' }] })
    const user = renderApp(page(3))

    await user.type(await screen.findByRole('textbox', { name: /Participants/ }), 'x@calma.tn{Enter}')
    expect(await screen.findByText('Participant introuvable')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Retirer/ })).not.toBeInTheDocument()
  })

  it('is offered to clients only', async () => {
    mockApi({ ...ROUTES, 'GET /auth/me': [200, MANAGER], 'GET /equipment': [200, []] })
    renderApp(page())
    expect(await screen.findByRole('heading', { name: 'Salle Atlas' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Réserver/ })).not.toBeInTheDocument()
  })
})
