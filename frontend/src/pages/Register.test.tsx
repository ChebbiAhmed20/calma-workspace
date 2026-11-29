// CW-1 / US 1.1 — registration form (AC: form validated, profile required).
import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Register } from './Register'

function renderRegister() {
  render(
    <MantineProvider>
      <Register />
    </MantineProvider>,
  )
  return userEvent.setup()
}

function mockFetch(status: number, body: unknown) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }))
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Prénom/), 'Amira')
  await user.type(screen.getByLabelText(/^Nom/), 'Ben Salah')
  await user.type(screen.getByLabelText(/Email/), 'amira@example.com')
  await user.type(screen.getByLabelText(/Mot de passe/), 's3cret-pass')
  await user.click(screen.getByRole('combobox', { name: /Profil/ }))
  // hidden: Mantine's dropdown transition never finishes in jsdom, so options stay "hidden"
  await user.click(await screen.findByRole('option', { name: 'Développeur', hidden: true }))
}

describe('Register page', () => {
  it('shows errors and does not call the API when required fields are empty', async () => {
    const fetchSpy = mockFetch(201, {})
    const user = renderRegister()

    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(screen.getByText('Adresse email invalide')).toBeInTheDocument()
    expect(screen.getByText('Veuillez choisir un profil')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sends the form to the register endpoint without a role', async () => {
    const fetchSpy = mockFetch(201, { id: 1 })
    const user = renderRegister()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Compte créé')
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('/api/v1/auth/register')
    expect(JSON.parse(init!.body as string)).toEqual({
      first_name: 'Amira',
      last_name: 'Ben Salah',
      email: 'amira@example.com',
      password: 's3cret-pass',
      phone: null,
      profil: 'DEVELOPER',
    })
  })

  it('shows a message on the email field when the email is already used', async () => {
    mockFetch(409, { detail: 'An account with this email already exists.' })
    const user = renderRegister()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByText('Un compte existe déjà avec cet email')).toBeInTheDocument()
  })
})
