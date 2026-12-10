// CW-10 / US 2.2 — the Explorer: today's live status for every room, then the rooms free for a slot.
import { screen, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, describe, expect, it } from 'vitest'
import { ATLAS, callsTo, CLIENT, mockApi, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

const CARTHAGE = { ...ATLAS, id: 4, name: 'Salle Carthage', type: 'GROUP', capacity: 12, equipment: [] }
const DAY = (busy: unknown[] = []) => ({
  date: dayjs().format('YYYY-MM-DD'),
  opening_time: '00:00:00', // open all day, so the test does not depend on the clock
  closing_time: '23:59:00',
  buffer_minutes: 15,
  busy,
})
const SEARCH = '/explorer?date=2030-01-10&debut=09:07&fin=10:52&personnes=4'

const queryOf = (api: ReturnType<typeof mockApi>) =>
  Object.fromEntries(new URL(String(callsTo(api, 'GET /salles/available').at(-1)![0]), 'http://x').searchParams)

describe('Explorer before a search', () => {
  it('shows every room with its state today', async () => {
    const now = dayjs().hour() * 60 + dayjs().minute()
    const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`
    // Atlas is booked from now for one minute; Carthage is free.
    const api = mockApi({
      'GET /auth/me': [200, CLIENT],
      'GET /salles': [200, [ATLAS, CARTHAGE]],
      'GET /salles/creneaux': [200, DAY([{ salle_id: 3, start_time: hhmm(now), end_time: hhmm(now + 1) }])],
    })
    renderApp('/explorer')

    expect(await screen.findByRole('heading', { name: '2 salles' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Salle Atlas' })).toHaveTextContent(`Occupée jusqu’à ${hhmm(now + 1).slice(0, 5)}`)
    expect(screen.getByRole('link', { name: 'Salle Carthage' })).toHaveTextContent('Libre')
    expect(screen.getByRole('link', { name: 'Salle Atlas' })).toHaveAttribute('href', '/salles/3')
    expect(String(callsTo(api, 'GET /salles/creneaux')[0][0])).toContain(`date=${dayjs().format('YYYY-MM-DD')}`)
  })

  it('filters by type with the tabs', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles': [200, [ATLAS, CARTHAGE]], 'GET /salles/creneaux': [200, DAY()] })
    const user = renderApp('/explorer')
    await screen.findByRole('heading', { name: '2 salles' })

    await user.click(within(screen.getByRole('group', { name: 'Type de salle' })).getByRole('button', { name: 'Groupe' }))

    expect(await screen.findByRole('heading', { name: '1 salle' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Salle Atlas' })).not.toBeInTheDocument()
  })

  it('checks the search form before searching', async () => {
    const api = mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles': [200, [ATLAS]], 'GET /salles/creneaux': [200, DAY()] })
    const user = renderApp('/explorer')

    await user.click(await screen.findByRole('button', { name: 'Rechercher' }))

    expect(screen.getByText('Arrivée requise')).toBeInTheDocument()
    expect(screen.getByText('Départ requis')).toBeInTheDocument()
    expect(callsTo(api, 'GET /salles/available')).toHaveLength(0)
  })
})

describe('Explorer after a search', () => {
  it('sends the slot from the address and lists the free rooms', async () => {
    const api = mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles/available': [200, [ATLAS]] })
    renderApp(SEARCH)

    expect(await screen.findByRole('heading', { name: '1 salle libre' })).toBeInTheDocument()
    expect(queryOf(api)).toEqual({ date: '2030-01-10', start_time: '09:07', end_time: '10:52', nb_people: '4' })
    const card = screen.getByRole('link', { name: 'Salle Atlas' })
    expect(card).toHaveTextContent('Libre de 09:07 à 10:52')
    expect(card).toHaveTextContent('15,50 DT')
    // The room page receives the same search.
    expect(card).toHaveAttribute('href', '/salles/3?date=2030-01-10&debut=09%3A07&fin=10%3A52&personnes=4')
  })

  it('says when no room is free and clears the search', async () => {
    mockApi({
      'GET /auth/me': [200, CLIENT],
      'GET /salles/available': [200, []],
      'GET /salles': [200, [ATLAS]],
      'GET /salles/creneaux': [200, DAY()],
    })
    const user = renderApp(SEARCH)

    expect(await screen.findByText('Aucune salle libre sur ce créneau')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
    expect(await screen.findByRole('heading', { name: '1 salle' })).toBeInTheDocument()
  })

  it('shows the rule the backend refused', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles/available': [422, { detail: 'Ce créneau est déjà passé.' }] })
    renderApp(SEARCH)
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce créneau est déjà passé.')
  })
})
