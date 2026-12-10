// US 3.5 — group booking against the real API: the client adds a participant account by email,
// the participant is emailed and sees it in "Mes réservations", then the organizer cancels it.
import { expect, test, type Page } from '@playwright/test'
import { card, CLIENT_EMAIL, login, logout, mailCount, PARTICIPANT_EMAIL, search, shot, support } from './helpers'

test.beforeAll(() => {
  support('create-client', PARTICIPANT_EMAIL)
})

async function myReservations(page: Page) {
  await page.getByRole('link', { name: 'Mes réservations' }).click()
  await expect(page.getByRole('heading', { name: 'Mes réservations' })).toBeVisible()
}

async function logoutClean(page: Page) {
  await logout(page)
  // The next login must not be sent back to the previous user's page.
  expect(await page.evaluate(() => history.state?.usr?.from)).toBeUndefined()
}

test('book for a group, the participant sees it, the organizer cancels it', async ({ page }) => {
  // The client has other E2E bookings from the earlier specs: this one is the 11:07 one.
  const booking = page.getByRole('listitem').filter({ hasText: 'E2E Salle Atlas' }).filter({ hasText: '11:07' })

  // The organizer books for 3 people and adds the participant by email.
  await login(page, CLIENT_EMAIL)
  await search(page, '11:07', '12:00', '3')
  await card(page, 'E2E Salle Atlas').click()

  const participants = page.getByRole('textbox', { name: /Participants/ })
  await participants.fill('nobody-e2e@calma-e2e.tn')
  await page.getByRole('button', { name: 'Ajouter le participant' }).click()
  await expect(page.getByText('Participant introuvable')).toBeVisible()
  await participants.fill(PARTICIPANT_EMAIL)
  await page.getByRole('button', { name: 'Ajouter le participant' }).click()
  await expect(page.getByText('E2E Participant')).toBeVisible()
  await shot(page, 'group-booking-card')
  await page.getByRole('button', { name: 'Réserver E2E Salle Atlas' }).click()
  await expect(page.getByRole('status')).toContainText('Vos participants ont reçu un email.')
  await expect.poll(() => mailCount(PARTICIPANT_EMAIL)).toBe(1) // "vous participez"

  await expect(booking).toContainText('Vous organisez')
  await expect(booking.getByText('EP')).toBeVisible() // the participant's avatar
  await shot(page, 'my-reservations-organizer')
  await logoutClean(page)

  // The participant sees it on their own page.
  await login(page, PARTICIPANT_EMAIL)
  await myReservations(page)
  await expect(booking).toContainText('Organisée par')
  await expect(booking.getByRole('button', { name: /Annuler/ })).toHaveCount(0)
  await logoutClean(page)

  // The organizer cancels: the participant is emailed and the booking moves to "Annulées".
  await login(page, CLIENT_EMAIL)
  await myReservations(page)
  await booking.getByRole('button', { name: /Annuler la réservation/ }).click()
  await page
    .getByRole('dialog', { name: 'Annuler la réservation ?' })
    .getByRole('button', { name: 'Annuler la réservation' })
    .click()
  await expect(booking).toHaveCount(0)
  await expect.poll(() => mailCount(PARTICIPANT_EMAIL)).toBe(2) // "réservation annulée"
  await page.getByRole('tab', { name: 'Annulées' }).click()
  await expect(booking).toContainText('Annulée')
  await shot(page, 'my-reservations-cancelled')
  await logoutClean(page)

  await login(page, PARTICIPANT_EMAIL)
  await myReservations(page)
  await expect(page.getByText('Aucune réservation à venir')).toBeVisible()
})
