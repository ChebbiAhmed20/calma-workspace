// CW-1 / US 1.1 — registration with a profile; public sign-up never sends a role.
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { bodyOf, callsTo, CLIENT, mockApi, renderApp } from '../../test-utils'

afterEach(() => sessionStorage.clear())

async function fill(user: ReturnType<typeof renderApp>) {
  await user.type(screen.getByLabelText(/Prénom/), 'Amira')
  await user.type(screen.getByLabelText(/^Nom/), 'Ben Salah')
  await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
  await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
  await user.click(screen.getByRole('radio', { name: 'Étudiant' }))
}

describe('Register', () => {
  it('validates every field before calling the API', async () => {
    const api = mockApi({})
    const user = renderApp('/register', { token: null })

    await user.type(screen.getByLabelText(/Téléphone/), 'abc')
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(screen.getByText('Prénom requis (50 caractères max.)')).toBeInTheDocument()
    expect(screen.getByText('Adresse email invalide')).toBeInTheDocument()
    expect(screen.getByText('Le mot de passe doit contenir au moins 8 caractères')).toBeInTheDocument()
    expect(screen.getByText('Numéro de téléphone invalide')).toBeInTheDocument()
    expect(screen.getByText('Choisissez un profil')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('creates the account without a role, then asks for the emailed code', async () => {
    const api = mockApi({ 'POST /auth/register': [201, CLIENT] })
    const user = renderApp('/register', { token: null })

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByRole('heading', { name: 'Vérifiez votre email' })).toBeInTheDocument()
    expect(screen.getByText('amira@example.com')).toBeInTheDocument()
    expect(bodyOf(callsTo(api, 'POST /auth/register')[0])).toEqual({
      first_name: 'Amira',
      last_name: 'Ben Salah',
      email: 'amira@example.com',
      password: 's3cret-pass',
      phone: null,
      profil: 'STUDENT',
    })
    expect(sessionStorage.getItem('calma.token')).toBeNull() // no session before verification
  })

  it('shows a taken email on the email field', async () => {
    mockApi({ 'POST /auth/register': [409, { detail: 'Un compte existe déjà avec cet email.' }] })
    const user = renderApp('/register', { token: null })

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByText('Un compte existe déjà avec cet email')).toBeInTheDocument()
  })
})
