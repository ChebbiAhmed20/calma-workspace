// US 2.2 — Explorer search, US 3.1 — booking from the room page, US 3.2 — overlap refused,
// US 3.3 — cleaning gap, against the real API (room "E2E Salle Atlas", capacity 12,
// reserved tomorrow 09:00-10:00 by the rooms spec).
import { expect, test, type Page } from '@playwright/test'
import { card, CLIENT_EMAIL, login, search, setTime, shot, support, tomorrow } from './helpers'

const atlas = (page: Page) => card(page, 'E2E Salle Atlas')

/** Opens the room from the search results; the room page keeps the searched slot. */
async function openAtlas(page: Page) {
  await atlas(page).click()
  await expect(page.getByRole('heading', { name: 'E2E Salle Atlas' })).toBeVisible()
}

const book = (page: Page) => page.getByRole('button', { name: 'Réserver E2E Salle Atlas' }).click()

test.beforeEach(async ({ page }) => {
  await login(page, CLIENT_EMAIL)
  await expect(page.getByRole('form', { name: 'Rechercher une salle' })).toBeVisible()
})

test('before a search, every room shows its state today', async ({ page }) => {
  await expect(atlas(page)).toContainText(/Libre|Occupée|Complet/)
  await shot(page, 'explore-today')
})

test('a reserved room is hidden, and shown again after the 15-minute gap', async ({ page }) => {
  await search(page, '09:30', '11:00')
  await expect(atlas(page)).toHaveCount(0)

  await search(page, '10:15', '11:00')
  await expect(atlas(page)).toHaveCount(1)
  await expect(atlas(page)).toContainText('Libre de 10:15 à 11:00')
  await shot(page, 'explore-results')
})

test('capacity and type filters', async ({ page }) => {
  await search(page, '14:00', '15:00', '13')
  await expect(atlas(page)).toHaveCount(0) // capacity 12

  await search(page, '14:00', '15:00', '2')
  const types = page.getByRole('group', { name: 'Type de salle' })
  await types.getByRole('button', { name: 'Formation' }).click()
  await expect(atlas(page)).toHaveCount(0) // it is a meeting room
  await types.getByRole('button', { name: 'Réunion' }).click()
  await expect(atlas(page)).toHaveCount(1)
})

test('empty state when nothing fits, and a result opens the room', async ({ page }) => {
  await search(page, '14:00', '15:00', '9999')
  await expect(page.getByText('Aucune salle libre sur ce créneau')).toBeVisible()
  await shot(page, 'explore-empty')

  await search(page, '14:00', '15:00', '2')
  await openAtlas(page)
  await expect(page.getByRole('button', { name: 'Modifier la salle' })).toHaveCount(0) // client: no management
  await shot(page, 'room-page')
})

test('the room page says why a slot cannot be booked before sending it', async ({ page }) => {
  await search(page, '10:15', '11:00')
  await openAtlas(page)
  // Move the arrival into the morning booking (09:00-10:00).
  await setTime(page, 'Arrivée', '09:30')
  await expect(page.getByRole('alert')).toContainText('La salle est déjà réservée sur ce créneau.')
})

test('a client books any minute, and the slot is then taken', async ({ page }) => {
  await search(page, '16:07', '17:22')
  await openAtlas(page)
  await expect(page.getByText(/× 1 h 15/)).toBeVisible() // the price estimate
  await shot(page, 'booking-card')
  await book(page)

  await expect(page.getByRole('status')).toContainText('E2E Salle Atlas est réservée pour vous')
  await expect(page.getByRole('listitem').filter({ hasText: '16:07 – 17:22' })).toContainText('Paiement en attente')
  await shot(page, 'booked')

  // Searching again: the booking (PENDING) blocks the slot plus the 15-minute gap.
  await page.getByRole('link', { name: 'Explorer' }).click()
  await search(page, '17:30', '18:00')
  await expect(atlas(page)).toHaveCount(0)
  await search(page, '17:37', '18:00')
  await expect(atlas(page)).toHaveCount(1)
})

test('booking a slot someone took meanwhile is refused with a message', async ({ page }) => {
  await search(page, '18:03', '19:00')
  await openAtlas(page)

  // Another client books an overlapping slot while the room page is open.
  support('add-reservation', 'E2E Salle Atlas', tomorrow().iso, '18:30', '19:30')

  await book(page)
  await expect(page.getByRole('alert')).toHaveText('Cette salle est déjà réservée sur ce créneau.')
  await shot(page, 'booking-conflict')
})

test('a booking too close to another gets the cleaning-time message', async ({ page }) => {
  await search(page, '15:00', '15:30')
  await openAtlas(page)

  // Meanwhile someone books 14:00-14:52: no overlap, but only 8 min left for cleaning.
  support('add-reservation', 'E2E Salle Atlas', tomorrow().iso, '14:00', '14:52')

  await book(page)
  await expect(page.getByRole('alert')).toHaveText(
    'Il faut laisser 15 min de nettoyage entre deux réservations de cette salle.',
  )
  await shot(page, 'booking-cleaning-gap')
})
