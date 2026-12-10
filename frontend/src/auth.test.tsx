// CW-7 / US 1.2 — login, session token, protected routes, role-based navigation, logout.
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ATLAS, bodyOf, callsTo, CLIENT, MANAGER, mockApi, renderApp } from './test-utils'

afterEach(() => sessionStorage.clear())

// The client's home: the Explorer search form.
const searchHeading = () => screen.findByRole('form', { name: 'Rechercher une salle' })
const loginHeading = () => screen.findByRole('heading', { name: 'Se connecter' })

describe('Login', () => {
  it('validates the form before calling the API', async () => {
    const api = mockApi({})
    const user = renderApp('/login', { token: null })

    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(screen.getByText('Adresse email invalide')).toBeInTheDocument()
    expect(screen.getByText('Mot de passe requis')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('stores the token and opens the Explorer', async () => {
    const api = mockApi({
      'POST /auth/login': [200, { access_token: 'tok-123', token_type: 'bearer', user: CLIENT }],
    })
    const user = renderApp('/login', { token: null })

    await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
    await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await searchHeading()).toBeInTheDocument()
    expect(sessionStorage.getItem('calma.token')).toBe('tok-123')
    expect(bodyOf(callsTo(api, 'POST /auth/login')[0])).toEqual({
      email: 'amira@example.com',
      password: 's3cret-pass',
    })
  })

  it('shows an error on wrong credentials', async () => {
    mockApi({ 'POST /auth/login': [401, { detail: 'Email ou mot de passe incorrect.' }] })
    const user = renderApp('/login', { token: null })

    await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
    await user.type(screen.getByLabelText(/Mot de passe/), 'wrong-pass')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou mot de passe incorrect')
    expect(sessionStorage.getItem('calma.token')).toBeNull()
  })

  it('explains when the server cannot be reached', async () => {
    globalThis.fetch = (() => Promise.reject(new TypeError('offline'))) as typeof fetch
    const user = renderApp('/login', { token: null })

    await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
    await user.type(screen.getByLabelText(/Mot de passe/), 'whatever')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de joindre le serveur')
  })

  it('returns to the page that was asked for before login', async () => {
    mockApi({
      'POST /auth/login': [200, { access_token: 't', token_type: 'bearer', user: CLIENT }],
      'GET /salles/3': [200, ATLAS],
    })
    const user = renderApp('/salles/3', { token: null })

    await loginHeading()
    await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
    await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByRole('heading', { name: 'Salle Atlas' })).toBeInTheDocument()
  })
})

describe('Session', () => {
  it('redirects to login when there is no token', async () => {
    mockApi({})
    renderApp('/explorer', { token: null })
    expect(await loginHeading()).toBeInTheDocument()
  })

  it('restores the user from a stored token and sends it as Bearer', async () => {
    const api = mockApi({ 'GET /auth/me': [200, CLIENT] })
    const user = renderApp('/explorer')

    await user.click(await screen.findByRole('button', { name: 'Mon compte' }))
    expect(await screen.findByText('Amira Ben Salah')).toBeInTheDocument()
    expect(screen.getByText('Client')).toBeInTheDocument()
    const init = callsTo(api, 'GET /auth/me')[0][1] as RequestInit
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })

  it('drops an expired token and goes to login', async () => {
    mockApi({ 'GET /auth/me': [401, { detail: 'Session invalide ou expirée.' }] })
    renderApp('/explorer', { token: 'expired' })

    expect(await loginHeading()).toBeInTheDocument()
    expect(sessionStorage.getItem('calma.token')).toBeNull()
  })

  it('logs out when the token expires while the app is open', async () => {
    mockApi({
      'GET /auth/me': [200, MANAGER],
      'GET /salles': [401, { detail: 'Session invalide ou expirée.' }],
      'GET /equipment': [401, { detail: 'Session invalide ou expirée.' }],
    })
    renderApp('/salles')

    expect(await loginHeading()).toBeInTheDocument()
    expect(sessionStorage.getItem('calma.token')).toBeNull()
  })

  it('logs out from the account menu', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT] })
    const user = renderApp('/explorer')

    await user.click(await screen.findByRole('button', { name: 'Mon compte' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }))

    expect(await loginHeading()).toBeInTheDocument()
    expect(sessionStorage.getItem('calma.token')).toBeNull()
  })

  it('after logging out, the next person lands on the home page, not the last page', async () => {
    mockApi({
      'GET /auth/me': [200, CLIENT],
      'GET /reservations/mine': [200, []],
      'POST /auth/login': [200, { access_token: 'tok-2', token_type: 'bearer', user: MANAGER }],
    })
    const user = renderApp('/mes-reservations')
    await user.click(await screen.findByRole('button', { name: 'Mon compte' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }))
    await loginHeading()

    await user.type(screen.getByLabelText(/Email/), MANAGER.email)
    await user.type(screen.getByLabelText(/Mot de passe/), 'secret-password')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    // The manager's home is the dashboard.
    expect(await screen.findByRole('link', { name: 'Tableau de bord', current: 'page' })).toBeInTheDocument()
  })

  it('has no profile page any more', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT] })
    renderApp('/profil')
    expect(await screen.findByText('Page introuvable')).toBeInTheDocument()
  })
})

describe('Navigation by role', () => {
  it('shows a client the Explorer and their bookings, not the rooms page', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT] })
    renderApp('/explorer')

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByRole('link', { name: 'Explorer' })).toHaveAttribute('href', '/explorer')
    expect(within(nav).getByRole('link', { name: 'Mes réservations' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Salles' })).not.toBeInTheDocument()
  })

  it.each([
    ['CLIENT', () => searchHeading()],
    ['MANAGER', () => screen.findByRole('link', { name: 'Tableau de bord', current: 'page' })],
    ['PAYMENT_AGENT', () => screen.findByRole('heading', { name: 'Paiements' })],
    ['TRACKING_AGENT', () => screen.findByRole('heading', { name: 'Planning du jour' })],
  ])('sends a %s from / to their own home page', async (role, home) => {
    mockApi({ 'GET /auth/me': [200, { ...CLIENT, role }] })
    renderApp('/')
    expect(await home()).toBeInTheDocument()
  })

  it('sends the old search address to the Explorer', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT] })
    renderApp('/recherche')
    expect(await searchHeading()).toBeInTheDocument()
  })

  it('shows the manager the rooms page too', async () => {
    mockApi({ 'GET /auth/me': [200, MANAGER] })
    renderApp('/salles')

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByRole('link', { name: 'Salles' })).toHaveAttribute('href', '/salles')
  })

  it.each([
    ['TRACKING_AGENT', 'Planning du jour'],
    ['PAYMENT_AGENT', 'Paiements'],
  ])('sends a %s away from the manager-only rooms page', async (role, heading) => {
    mockApi({ 'GET /auth/me': [200, { ...CLIENT, role }] })
    renderApp('/salles')
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
  })

  it('sends a CLIENT away from the manager-only rooms page', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT] })
    renderApp('/salles')
    expect(await searchHeading()).toBeInTheDocument()
  })

  it('shows a 404 page inside the app for unknown URLs', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT] })
    renderApp('/nulle-part')
    expect(await screen.findByText('Page introuvable')).toBeInTheDocument()
  })
})
