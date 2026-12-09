// CW-9 / US 2.1 — the manager creates, edits and deletes rooms and equipment; room details.
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ATLAS,
  bodyOf,
  callsTo,
  CLIENT,
  dialog,
  MANAGER,
  mockApi,
  pick,
  PROJECTOR,
  renderApp,
} from '../../test-utils'

afterEach(() => sessionStorage.clear())

const ROUTES: Record<string, [number, unknown]> = {
  'GET /auth/me': [200, MANAGER],
  'GET /salles': [200, [ATLAS]],
  'GET /equipment': [200, [PROJECTOR]],
}

describe('Rooms list', () => {
  it('lists rooms with type, capacity, rates and equipment', async () => {
    mockApi(ROUTES)
    renderApp('/salles')

    const row = (await screen.findByText('Salle Atlas')).closest('tr')!
    expect(within(row).getByText('Réunion')).toBeInTheDocument()
    expect(within(row).getByText('8')).toBeInTheDocument()
    expect(within(row).getByText(/15,50\sDT/)).toBeInTheDocument()
    expect(within(row).getByText('Projecteur')).toBeInTheDocument()
  })

  it('filters by name and offers to clear the filter', async () => {
    mockApi(ROUTES)
    const user = renderApp('/salles')

    await user.type(await screen.findByLabelText('Rechercher une salle'), 'carthage')

    expect(screen.queryByText('Salle Atlas')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }))
    expect(screen.getByText('Salle Atlas')).toBeInTheDocument()
  })

  it('shows an empty state with a create button when there are no rooms', async () => {
    mockApi({ ...ROUTES, 'GET /salles': [200, []] })
    renderApp('/salles')
    expect(await screen.findByText('Aucune salle pour le moment')).toBeInTheDocument()
  })

  it('shows the error and retries', async () => {
    const api = mockApi({ ...ROUTES, 'GET /salles': [500, { detail: 'Erreur serveur.' }] })
    const user = renderApp('/salles')

    expect(await screen.findByText('Erreur serveur.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await vi.waitFor(() => expect(callsTo(api, 'GET /salles')).toHaveLength(2))
  })
})

describe('Create, edit, delete', () => {
  it('creates a room from the drawer', async () => {
    const api = mockApi({ ...ROUTES, 'POST /salles': [201, { ...ATLAS, id: 9, name: 'Salle Carthage' }] })
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Nouvelle salle' }))
    const drawer = await dialog()
    await user.type(within(drawer).getByLabelText(/Nom/), '  Salle Carthage ')
    await pick(user, within(drawer).getByRole('combobox', { name: /Type/ }), 'Formation')
    await user.type(within(drawer).getByLabelText(/Capacité/), '20')
    await user.type(within(drawer).getByLabelText(/Tarif horaire/), '12.5')
    await user.type(within(drawer).getByLabelText(/Tarif journalier/), '80')
    await user.click(within(drawer).getByRole('button', { name: 'Créer la salle' }))

    await vi.waitFor(() => expect(callsTo(api, 'POST /salles')).toHaveLength(1))
    expect(bodyOf(callsTo(api, 'POST /salles')[0])).toEqual({
      name: 'Salle Carthage',
      type: 'TRAINING',
      capacity: 20,
      hourly_rate: '12.5',
      daily_rate: '80',
      equipment_ids: [],
    })
    await vi.waitFor(() => expect(callsTo(api, 'GET /salles')).toHaveLength(2)) // list reloaded
  })

  it('validates the form before calling the API', async () => {
    const api = mockApi(ROUTES)
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Nouvelle salle' }))
    const drawer = await dialog()
    await user.click(within(drawer).getByRole('button', { name: 'Créer la salle' }))

    expect(within(drawer).getByText('Nom requis (100 caractères max.)')).toBeInTheDocument()
    expect(within(drawer).getByText('Choisissez un type')).toBeInTheDocument()
    expect(within(drawer).getByText('Capacité entre 1 et 10 000')).toBeInTheDocument()
    expect(callsTo(api, 'POST /salles')).toHaveLength(0)
  })

  it('edits a room and shows a taken name on the name field', async () => {
    const api = mockApi({ ...ROUTES, 'PUT /salles/3': [409, { detail: 'Une salle porte déjà ce nom.' }] })
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Actions pour Salle Atlas' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Modifier' }))
    const drawer = await dialog()
    expect(within(drawer).getByLabelText(/Nom/)).toHaveValue('Salle Atlas')
    await user.click(within(drawer).getByRole('button', { name: 'Enregistrer' }))

    expect(await within(drawer).findByText('Une salle porte déjà ce nom.')).toBeInTheDocument()
    expect(bodyOf(callsTo(api, 'PUT /salles/3')[0])).toMatchObject({ name: 'Salle Atlas', equipment_ids: [2] })
  })

  it('uploads the chosen photo once the room is created', async () => {
    const created = { ...ATLAS, id: 9, name: 'Salle Carthage' }
    const api = mockApi({
      ...ROUTES,
      'POST /salles': [201, created],
      'POST /salles/9/photo': [200, { ...created, photo_url: '/api/v1/uploads/salles/abc.jpg' }],
    })
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Nouvelle salle' }))
    const drawer = await dialog()
    await user.type(within(drawer).getByLabelText(/Nom/), 'Salle Carthage')
    await pick(user, within(drawer).getByRole('combobox', { name: /Type/ }), 'Formation')
    await user.type(within(drawer).getByLabelText(/Capacité/), '20')
    await user.type(within(drawer).getByLabelText(/Tarif horaire/), '12')
    await user.type(within(drawer).getByLabelText(/Tarif journalier/), '80')
    const file = new File(['img'], 'carthage.png', { type: 'image/png' })
    await user.upload(drawer.querySelector('input[type="file"]') as HTMLInputElement, file)
    expect(within(drawer).getByRole('img', { name: 'Photo de la salle' })).toBeInTheDocument()
    await user.click(within(drawer).getByRole('button', { name: 'Créer la salle' }))

    await vi.waitFor(() => expect(callsTo(api, 'POST /salles/9/photo')).toHaveLength(1))
    const sent = (callsTo(api, 'POST /salles/9/photo')[0][1] as RequestInit).body as FormData
    expect(sent.get('photo')).toBe(file)
    // The upload is multipart: no JSON content type forced on it.
    expect((callsTo(api, 'POST /salles/9/photo')[0][1] as RequestInit).headers).not.toHaveProperty('Content-Type')
  })

  it('refuses a file that is not a JPEG, PNG or WebP image before saving', async () => {
    const api = mockApi(ROUTES)
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Nouvelle salle' }))
    const drawer = await dialog()
    const input = drawer.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'plan.pdf', { type: 'application/pdf' })] } })

    expect(await within(drawer).findByRole('alert')).toHaveTextContent('Choisissez une image JPEG, PNG ou WebP.')
    expect(callsTo(api, 'POST /salles')).toHaveLength(0)
  })

  it('removes the current photo when saving', async () => {
    const withPhoto = { ...ATLAS, photo_url: '/api/v1/uploads/salles/old.jpg' }
    const api = mockApi({
      ...ROUTES,
      'GET /salles': [200, [withPhoto]],
      'PUT /salles/3': [200, withPhoto],
      'DELETE /salles/3/photo': [200, ATLAS],
    })
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Actions pour Salle Atlas' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Modifier' }))
    const drawer = await dialog()
    await user.click(within(drawer).getByRole('button', { name: 'Retirer la photo' }))
    expect(within(drawer).getByRole('button', { name: 'Choisir une image' })).toBeInTheDocument()
    await user.click(within(drawer).getByRole('button', { name: 'Enregistrer' }))

    await vi.waitFor(() => expect(callsTo(api, 'DELETE /salles/3/photo')).toHaveLength(1))
  })

  it('deletes a room only after confirmation', async () => {
    const api = mockApi({ ...ROUTES, 'DELETE /salles/3': [204, null] })
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Actions pour Salle Atlas' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    const confirm = await dialog()
    expect(confirm).toHaveTextContent('Supprimer définitivement « Salle Atlas »')
    expect(callsTo(api, 'DELETE /salles/3')).toHaveLength(0)
    await user.click(within(confirm).getByRole('button', { name: 'Supprimer la salle' }))

    await vi.waitFor(() => expect(callsTo(api, 'DELETE /salles/3')).toHaveLength(1))
  })

  it('keeps the dialog open with the reason when the room has reservations', async () => {
    mockApi({
      ...ROUTES,
      'DELETE /salles/3': [409, { detail: 'Cette salle a des réservations et ne peut pas être supprimée.' }],
    })
    const user = renderApp('/salles')

    await user.click(await screen.findByRole('button', { name: 'Actions pour Salle Atlas' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    const confirm = await dialog()
    await user.click(within(confirm).getByRole('button', { name: 'Supprimer la salle' }))

    expect(await within(confirm).findByRole('alert')).toHaveTextContent('a des réservations')
  })
})

describe('Equipment', () => {
  const openTab = async (user: ReturnType<typeof renderApp>) =>
    user.click(await screen.findByRole('tab', { name: /Équipements/ }))

  it('adds equipment to the catalogue', async () => {
    const api = mockApi({ ...ROUTES, 'POST /equipment': [201, { id: 5, name: 'Écran' }] })
    const user = renderApp('/salles')

    await openTab(user)
    await user.type(await screen.findByLabelText('Nouvel équipement'), ' Écran ')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    await vi.waitFor(() => expect(callsTo(api, 'POST /equipment')).toHaveLength(1))
    expect(bodyOf(callsTo(api, 'POST /equipment')[0])).toEqual({ name: 'Écran' })
  })

  it('says when the equipment already exists', async () => {
    mockApi({ ...ROUTES, 'POST /equipment': [409, { detail: 'Cet équipement existe déjà.' }] })
    const user = renderApp('/salles')

    await openTab(user)
    await user.type(await screen.findByLabelText('Nouvel équipement'), 'projecteur')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(await screen.findByText('Cet équipement existe déjà')).toBeInTheDocument()
  })

  it('asks before deleting and says how many rooms use it', async () => {
    const api = mockApi({ ...ROUTES, 'DELETE /equipment/2': [204, null] })
    const user = renderApp('/salles')

    await openTab(user)
    expect(await screen.findByText('Utilisé dans 1 salle')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Supprimer Projecteur' }))
    const confirm = await dialog()
    expect(confirm).toHaveTextContent('Il sera retiré de 1 salle.')
    expect(callsTo(api, 'DELETE /equipment/2')).toHaveLength(0)
    await user.click(within(confirm).getByRole('button', { name: 'Supprimer' }))

    await vi.waitFor(() => expect(callsTo(api, 'DELETE /equipment/2')).toHaveLength(1))
  })
})

describe('Room details', () => {
  it('shows the room to the manager with edit and delete', async () => {
    mockApi({ ...ROUTES, 'GET /salles/3': [200, ATLAS] })
    renderApp('/salles/3')

    expect(await screen.findByRole('heading', { name: 'Salle Atlas' })).toBeInTheDocument()
    expect(screen.getByText('Jusqu’à 8')).toBeInTheDocument()
    expect(screen.getByText('Projecteur')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Modifier la salle' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Supprimer' })).toBeInTheDocument()
  })

  it('shows a client the room without manager actions', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles/3': [200, ATLAS] })
    renderApp('/salles/3')

    expect(await screen.findByRole('heading', { name: 'Salle Atlas' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Modifier la salle' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réserver Salle Atlas' })).toBeInTheDocument()
    // Back link goes to the Explorer, not to the manager-only list.
    expect(within(screen.getByRole('main')).getByRole('link', { name: /Explorer/ })).toHaveAttribute('href', '/explorer')
  })

  it('says when the room does not exist', async () => {
    mockApi({ 'GET /auth/me': [200, CLIENT], 'GET /salles/99': [404, { detail: 'Salle introuvable.' }] })
    renderApp('/salles/99')

    expect(await screen.findByText('Cette salle n’existe pas ou a été supprimée')).toBeInTheDocument()
  })
})
