import { screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import { mockApi, renderApp } from '../../test-utils'

beforeAll(() => {
  window.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
    root = null
    rootMargin = ''
    thresholds = []
  } as unknown as typeof IntersectionObserver
})

describe('Landing page', () => {
  it('renders the full-bleed hero, search pill, tonal sections, and auth CTAs at /', async () => {
    mockApi({})
    renderApp('/', { token: null })

    expect(
      await screen.findByRole('heading', { name: /Votre place au calme, réservée à l’heure choisie\./i }),
    ).toBeInTheDocument()

    expect(screen.getByRole('region', { name: 'Aperçu de recherche rapide' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Créer un compte' })[0]).toHaveAttribute('href', '/register')
    expect(screen.getAllByRole('link', { name: 'Se connecter' })[0]).toHaveAttribute('href', '/login')

    expect(screen.getByRole('img', { name: /Intérieur lumineux du centre Calma WorkSpace/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Chaque espace pensé pour un usage précis' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'De la recherche au reçu, tout est lisible d’avance' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Un centre pensé pour chaque profil et pour l’équipe qui l’anime' }),
    ).toBeInTheDocument()
  })

  it('switches room types in the interactive space showcase', async () => {
    mockApi({})
    const user = renderApp('/', { token: null })

    const tablist = await screen.findByRole('tablist', { name: 'Types de salles Calma' })
    expect(screen.getByRole('heading', { name: 'Collaborer autour d’une vraie table' })).toBeInTheDocument()

    await user.click(within(tablist).getByRole('tab', { name: 'Formation' }))
    expect(await screen.findByRole('heading', { name: 'Animer ateliers et formations' })).toBeInTheDocument()
  })

  it('switches steps in the booking story and profiles in the audience section', async () => {
    mockApi({})
    const user = renderApp('/', { token: null })

    await user.click(await screen.findByRole('button', { name: /04\s*Tarif exact/i }))
    expect(await screen.findByText('Reçu de paiement Calma')).toBeInTheDocument()

    const profileGroup = screen.getByRole('group', { name: 'Sélectionner un profil client' })
    await user.click(within(profileGroup).getByRole('button', { name: 'Entrepreneur' }))
    expect(
      await screen.findByRole('heading', { name: 'Accueillir des clients et animer des formations' }),
    ).toBeInTheDocument()
  })
})
