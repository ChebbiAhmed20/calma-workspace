// Email verification: the 6-digit code unlocks the account and logs the user in.
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { bodyOf, callsTo, CLIENT, mockApi, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

const TOKEN = { access_token: 'tok-new', token_type: 'bearer', user: CLIENT }

async function registerAs(user: ReturnType<typeof renderApp>) {
  await user.type(screen.getByLabelText(/Prénom/), 'Amira')
  await user.type(screen.getByLabelText(/^Nom/), 'Ben Salah')
  await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
  await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
  await user.click(screen.getByRole('radio', { name: 'Étudiant' }))
  await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))
  await screen.findByRole('heading', { name: 'Vérifiez votre email' })
}

/** The resend countdown, whose number sits in its own element. */
const countdown = (seconds: number) => (_: string, el: Element | null) =>
  el?.tagName === 'SPAN' && el.textContent === `renvoyez le code dans ${seconds} s`

const codeBoxes = () => screen.getAllByLabelText('Code de vérification')

describe('Verify email', () => {
  it('logs in with the right code and opens the Explorer', async () => {
    const api = mockApi({
      'POST /auth/register': [201, CLIENT],
      'POST /auth/verify-email': [200, TOKEN],
    })
    const user = renderApp('/register', { token: null })
    await registerAs(user)

    await user.type(codeBoxes()[0], '123456') // completing the 6 digits submits

    expect(await screen.findByRole('form', { name: 'Rechercher une salle' })).toBeInTheDocument()
    expect(bodyOf(callsTo(api, 'POST /auth/verify-email')[0])).toEqual({
      email: 'amira@example.com',
      code: '123456',
    })
    expect(sessionStorage.getItem('calma.token')).toBe('tok-new')
  })

  it('shows the backend reason for a wrong code and clears the boxes', async () => {
    mockApi({
      'POST /auth/register': [201, CLIENT],
      'POST /auth/verify-email': [400, { detail: 'Code incorrect.' }],
    })
    const user = renderApp('/register', { token: null })
    await registerAs(user)

    await user.type(codeBoxes()[0], '000000')

    expect(await screen.findByRole('alert')).toHaveTextContent('Code incorrect.')
    expect(codeBoxes().every((box) => (box as HTMLInputElement).value === '')).toBe(true)
    expect(sessionStorage.getItem('calma.token')).toBeNull()
  })

  it('asks for all six digits before calling the API', async () => {
    const api = mockApi({ 'POST /auth/register': [201, CLIENT] })
    const user = renderApp('/register', { token: null })
    await registerAs(user)

    await user.type(codeBoxes()[0], '123')
    await user.click(screen.getByRole('button', { name: 'Vérifier' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Entrez les 6 chiffres du code.')
    expect(callsTo(api, 'POST /auth/verify-email')).toHaveLength(0)
  })

  it('waits a minute before offering a new code', async () => {
    mockApi({ 'POST /auth/register': [201, CLIENT] })
    const user = renderApp('/register', { token: null })
    await registerAs(user)

    expect(screen.getByText(countdown(60))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'renvoyez le code' })).not.toBeInTheDocument()
  })

  it('sends an unverified user from login to the code page with a fresh code', async () => {
    const api = mockApi({
      'POST /auth/login': [403, { detail: 'Vérifiez votre adresse email avant de vous connecter.' }],
      'POST /auth/resend-code': [204, null],
    })
    const user = renderApp('/login', { token: null })

    await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
    await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByRole('heading', { name: 'Vérifiez votre email' })).toBeInTheDocument()
    expect(await screen.findByText('Un nouveau code vous a été envoyé.')).toBeInTheDocument()
    expect(callsTo(api, 'POST /auth/resend-code')).toHaveLength(1)
    expect(bodyOf(callsTo(api, 'POST /auth/resend-code')[0])).toEqual({ email: 'amira@example.com' })
  })

  it('right after sign-up, login lands on the code page without an error', async () => {
    mockApi({
      'POST /auth/login': [403, { detail: 'Vérifiez votre adresse email avant de vous connecter.' }],
      'POST /auth/resend-code': [429, { detail: 'Attendez une minute avant de demander un nouveau code.' }],
    })
    const user = renderApp('/login', { token: null })

    await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
    await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByText(countdown(60))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('without an email to verify, goes back to login', async () => {
    mockApi({})
    renderApp('/verifier', { token: null })
    expect(await screen.findByRole('heading', { name: 'Se connecter' })).toBeInTheDocument()
  })
})
