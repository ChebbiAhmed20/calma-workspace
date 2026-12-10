// CW-16 / US 3.5 — my bookings in three tabs, as organizer or participant; the organizer cancels.
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { callsTo, CLIENT, MANAGER, mockApi, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

const AMIRA = { id: CLIENT.id, first_name: 'Amira', last_name: 'Ben Salah' }
const SAMI = { id: 11, first_name: 'Sami', last_name: 'Gharbi' }

const base = {
  salle_id: 3,
  salle_name: 'Salle Atlas',
  purpose: 'MEETING',
  reservation_date: '2030-01-10',
  start_time: '09:00:00',
  end_time: '10:30:00',
  nb_people: 3,
  total_price: '0',
  status: 'PENDING',
}
const ORGANIZED = { ...base, id: 7, is_organizer: true, organizer: AMIRA, participants: [SAMI] }
const INVITED = {
  ...base,
  id: 8,
  salle_name: 'Salle Carthage',
  start_time: '14:00:00',
  end_time: '15:00:00',
  status: 'CONFIRMED',
  is_organizer: false,
  organizer: SAMI,
  participants: [AMIRA],
}

describe('My reservations', () => {
  it('lists bookings with the role, and only the organizer can cancel', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /reservations/mine': [200, [ORGANIZED, INVITED]] })
    renderApp('/mes-reservations')

    const atlas = await screen.findByRole('listitem', { name: /Salle Atlas/ })
    expect(atlas).toHaveTextContent('09:00 – 10:30')
    expect(atlas).toHaveTextContent('Réunion')
    expect(atlas).toHaveTextContent('Paiement en attente')
    expect(atlas).toHaveTextContent('Vous organisez')
    expect(within(atlas).getByText('SG')).toBeInTheDocument() // Sami's avatar
    expect(within(atlas).getByRole('button', { name: /Annuler/ })).toBeInTheDocument()

    const carthage = screen.getByRole('listitem', { name: /Salle Carthage/ })
    expect(carthage).toHaveTextContent('Confirmée')
    expect(carthage).toHaveTextContent('Organisée par Sami Gharbi')
    expect(within(carthage).queryByRole('button', { name: /Annuler/ })).not.toBeInTheDocument()
  })

  it('shows the amount, and a paid booking cannot be cancelled online', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /reservations/mine': [200, [{ ...ORGANIZED, total_price: '36.00', status: 'CONFIRMED' }]] })
    renderApp('/mes-reservations')

    const atlas = await screen.findByRole('listitem', { name: /Salle Atlas/ })
    expect(atlas).toHaveTextContent('36,00 DT')
    expect(within(atlas).queryByRole('button', { name: /Annuler/ })).not.toBeInTheDocument()
  })

  it('cancels after confirmation and reloads the list', async () => {
    const api = mockApi({
      'GET /auth/me': [200, CLIENT],
      'GET /reservations/mine': [200, [ORGANIZED]],
      'POST /reservations/7/cancel': [200, { ...ORGANIZED, status: 'CANCELLED' }],
    })
    const user = renderApp('/mes-reservations')

    await user.click(await screen.findByRole('button', { name: 'Annuler la réservation Salle Atlas' }))
    const dialog = await screen.findByRole('dialog', { name: 'Annuler la réservation ?' })
    expect(dialog).toHaveTextContent('Les participants seront prévenus par email.')
    await user.click(within(dialog).getByRole('button', { name: 'Annuler la réservation' }))

    await waitFor(() => expect(callsTo(api, 'POST /reservations/7/cancel')).toHaveLength(1))
    await waitFor(() => expect(callsTo(api, 'GET /reservations/mine')).toHaveLength(2))
  })

  it('keeps the booking when the organizer changes their mind', async () => {
    const api = mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /reservations/mine': [200, [ORGANIZED]] })
    const user = renderApp('/mes-reservations')

    await user.click(await screen.findByRole('button', { name: 'Annuler la réservation Salle Atlas' }))
    await user.click(await screen.findByRole('button', { name: 'Garder' }))

    expect(callsTo(api, 'POST /reservations/7/cancel')).toHaveLength(0)
  })

  it('invites to search when there is nothing coming', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /reservations/mine': [200, []] })
    renderApp('/mes-reservations')
    expect(await screen.findByText('Aucune réservation à venir')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explorer les salles' })).toHaveAttribute('href', '/explorer')
  })

  it('opens the past and cancelled tabs with their own scope, without cancel buttons', async () => {
    const api = mockApi({
      'GET /auth/me': [200, CLIENT],
      'GET /reservations/mine': [200, [{ ...ORGANIZED, status: 'CANCELLED' }]],
    })
    const user = renderApp('/mes-reservations')
    await screen.findByRole('listitem', { name: /Salle Atlas/ })

    await user.click(screen.getByRole('tab', { name: 'Annulées' }))

    await waitFor(() => expect(String(callsTo(api, 'GET /reservations/mine').at(-1)![0])).toContain('scope=cancelled'))
    const atlas = await screen.findByRole('listitem', { name: /Salle Atlas/ })
    expect(atlas).toHaveTextContent('Annulée')
    expect(within(atlas).queryByRole('button', { name: /Annuler/ })).not.toBeInTheDocument()
    expect(String(callsTo(api, 'GET /reservations/mine')[0][0])).toContain('scope=upcoming')
  })

  it('confirms a booking made from a room page', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /reservations/mine': [200, [ORGANIZED]] })
    renderApp({
      pathname: '/mes-reservations',
      state: { booked: { id: 7, salle: 'Salle Atlas', date: '2030-01-10', start: '09:00', end: '10:30', participants: 1 } },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Salle Atlas est réservée pour vous')
    expect(screen.getByRole('status')).toHaveTextContent('Vos participants ont reçu un email.')
  })

  it('is in the navigation for clients only', async () => {
    mockApi({ 'GET /auth/me': [200, MANAGER] })
    renderApp('/salles')
    await screen.findByRole('link', { name: /Salles/ })
    expect(screen.queryByRole('link', { name: /Mes réservations/ })).not.toBeInTheDocument()
  })
})
