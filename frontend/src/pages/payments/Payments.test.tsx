// CW-18 / US 4.2: the payment agent records a payment at the desk, which confirms the booking.
// CW-19 / US 4.3: then generates the receipt and prints it.
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bodyOf, callsTo, CLIENT, mockApi, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

const AGENT = { ...CLIENT, id: 4, first_name: 'Nadia', last_name: 'Ben Ali', role: 'PAYMENT_AGENT', profil: null }
const ROW = {
  id: 121,
  salle_name: 'Kerkennah',
  reservation_date: '2030-01-10',
  start_time: '13:00:00',
  end_time: '15:00:00',
  purpose: 'MEETING',
  nb_people: 4,
  billing_mode: 'HOURLY',
  total_price: '36.00',
  hourly_rate: '18.00',
  status: 'PENDING',
  organizer: { id: 5, first_name: 'Yasmine', last_name: 'Ben Salah' },
  payment: null,
}
const OTHER = { ...ROW, id: 124, salle_name: 'Djerba', billing_mode: 'DAILY', total_price: '220.00', organizer: { id: 6, first_name: 'Lina', last_name: 'Chaabane' } }
const PAID = { id: 1, reservation_id: 121, amount: '36.00', method: 'CASH', status: 'PAID', paid_at: '2030-01-10T12:58:00', receipt_number: null }
const RECEIPT = {
  receipt_number: 'R-2030-000001',
  payment_id: 1,
  amount: '36.00',
  method: 'CASH',
  paid_at: '2030-01-10T12:58:00',
  agent_name: 'Nadia Ben Ali',
  client_name: 'Yasmine Ben Salah',
  reservation_id: 121,
  salle_name: 'Kerkennah',
  reservation_date: '2030-01-10',
  start_time: '13:00:00',
  end_time: '15:00:00',
  purpose: 'MEETING',
  nb_people: 4,
  billing_mode: 'HOURLY',
  hourly_rate: '18.00',
  minutes: 120,
}
const ROUTES: Record<string, [number, unknown]> = {
  'GET /auth/me': [200, AGENT],
  'GET /paiements/reservations': [200, [ROW, OTHER]],
}

describe('Payment desk', () => {
  it('is the payment agent’s home and lists what to collect with how it was priced', async () => {
    mockApi(ROUTES)
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Paiements' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Paiements', current: 'page' })).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Réservations à encaisser' })
    const [, first, second] = within(table).getAllByRole('row')
    expect(first).toHaveTextContent('Yasmine Ben Salah')
    expect(first).toHaveTextContent('18,00 DT × 2 h')
    expect(first).toHaveTextContent('36,00 DT')
    expect(second).toHaveTextContent('Tarif journée')
  })

  it('filters by client name or reservation number', async () => {
    mockApi(ROUTES)
    const user = renderApp('/paiements')
    await screen.findByRole('table')

    await user.type(screen.getByRole('textbox', { name: 'Rechercher' }), '124')
    expect(screen.getAllByRole('row')).toHaveLength(2)
    expect(screen.getByRole('table')).toHaveTextContent('Lina Chaabane')
  })

  it('records the payment with the total and method, then reloads', async () => {
    const api = mockApi({ ...ROUTES, 'POST /paiements': [201, PAID] })
    const user = renderApp('/paiements')

    await user.click(await screen.findByRole('button', { name: 'Encaisser la réservation 121' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Encaisser 36,00 DT')
    await waitFor(() => expect(within(dialog).getByRole('textbox', { name: 'Montant reçu' })).toHaveValue('36,00'))
    await user.click(within(dialog).getByRole('radio', { name: 'Carte' }))
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer le paiement' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(bodyOf(callsTo(api, 'POST /paiements')[0])).toEqual({ reservation_id: 121, amount: '36.00', method: 'ONLINE_CARD' })
    await waitFor(() => expect(callsTo(api, 'GET /paiements/reservations')).toHaveLength(2))
  })

  it('shows the server’s refusal inside the dialog', async () => {
    mockApi({ ...ROUTES, 'POST /paiements': [422, { detail: 'Montant incorrect : cette réservation coûte 36,00 DT.' }] })
    const user = renderApp('/paiements')

    await user.click(await screen.findByRole('button', { name: 'Encaisser la réservation 121' }))
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByRole('textbox', { name: 'Montant reçu' })
    await waitFor(() => expect(amount).toHaveValue('36,00'))
    await user.clear(amount)
    await user.type(amount, '30')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer le paiement' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Montant incorrect')
  })

  it('lists the paid bookings with their method', async () => {
    const api = mockApi({ ...ROUTES })
    const user = renderApp('/paiements')
    await screen.findByRole('table')
    api.mockRestore()
    mockApi({ ...ROUTES, 'GET /paiements/reservations': [200, [{ ...ROW, status: 'CONFIRMED', payment: PAID }]] })

    await user.click(screen.getByRole('radio', { name: 'Payées' }))
    const table = await screen.findByRole('table', { name: 'Réservations payées' })
    expect(table).toHaveTextContent('Espèces')
    expect(within(table).queryByRole('button', { name: /Encaisser/ })).not.toBeInTheDocument()
    expect(within(table).getByRole('link', { name: 'Reçu de la réservation 121' })).toHaveAttribute('href', '/paiements/1/recu')
  })

  it('generates the receipt with its details and prints it', async () => {
    const api = mockApi({ ...ROUTES, 'POST /paiements/1/recu': [201, RECEIPT] })
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const user = renderApp('/paiements/1/recu')

    const receipt = await screen.findByRole('document', { name: 'Reçu R-2030-000001' })
    expect(receipt).toHaveTextContent('Yasmine Ben Salah')
    expect(receipt).toHaveTextContent('n° 121, Kerkennah')
    expect(receipt).toHaveTextContent('13:00 – 15:00')
    expect(receipt).toHaveTextContent('18,00 DT × 2 h')
    expect(receipt).toHaveTextContent('Total payé36,00 DT')
    expect(receipt).toHaveTextContent('Espèces')
    expect(receipt).toHaveTextContent('Nadia Ben Ali')
    expect(callsTo(api, 'POST /paiements/1/recu')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Imprimer' }))
    expect(print).toHaveBeenCalledOnce()
  })

  it('is closed to clients', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles': [200, []] })
    renderApp('/paiements')
    expect(await screen.findByRole('link', { name: 'Explorer', current: 'page' })).toBeInTheDocument()
  })
})
