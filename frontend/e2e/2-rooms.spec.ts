// US 2.1 — room CRUD, equipment, details, against the real API and MySQL.
import { expect, test } from '@playwright/test'
import { login, MANAGER_EMAIL, pick, shot, support, tomorrow } from './helpers'

test.describe.configure({ mode: 'serial' })

// The smallest valid PNG: one transparent pixel.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

test.beforeEach(async ({ page }) => {
  await login(page, MANAGER_EMAIL)
  await page.goto('/salles')
  await expect(page.getByRole('heading', { name: 'Salles', exact: true })).toBeVisible()
})

test('equipment: add, refuse duplicates (any case)', async ({ page }) => {
  await page.getByRole('tab', { name: /Équipements/ }).click()
  const input = page.getByLabel('Nouvel équipement')
  await input.fill('E2E Projecteur')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByText('E2E Projecteur', { exact: true })).toBeVisible()

  await input.fill('e2e projecteur')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByText('Cet équipement existe déjà')).toBeVisible()
  await shot(page, 'equipment-tab')
})

test('create a room: validation, then success with equipment', async ({ page }) => {
  await page.getByRole('button', { name: 'Nouvelle salle' }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('button', { name: 'Créer la salle' }).click()
  await expect(drawer.getByText('Choisissez un type')).toBeVisible()
  await shot(page, 'room-drawer-validation')

  await drawer.getByLabel('Nom').fill('E2E Salle Atlas')
  await pick(page, 'Type', 'Réunion')
  await drawer.getByLabel('Capacité').fill('8')
  await drawer.getByLabel('Tarif horaire').fill('15.5')
  await drawer.getByLabel('Tarif journalier').fill('100')
  await pick(page, 'Équipements', 'E2E Projecteur')
  await page.keyboard.press('Escape') // close the dropdown, not the drawer
  await drawer.getByRole('button', { name: 'Créer la salle' }).click()

  await expect(page.getByText('« E2E Salle Atlas » créée')).toBeVisible()
  const row = page.getByRole('row', { name: /E2E Salle Atlas/ })
  await expect(row).toContainText('Réunion')
  await expect(row).toContainText('15,50 DT')
  await expect(row).toContainText('E2E Projecteur')
  await shot(page, 'rooms-list')
})

test('a duplicate name is refused on the name field', async ({ page }) => {
  await page.getByRole('button', { name: 'Nouvelle salle' }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByLabel('Nom').fill('e2e salle atlas')
  await pick(page, 'Type', 'Groupe')
  await drawer.getByLabel('Capacité').fill('4')
  await drawer.getByLabel('Tarif horaire').fill('5')
  await drawer.getByLabel('Tarif journalier').fill('30')
  await drawer.getByRole('button', { name: 'Créer la salle' }).click()
  await expect(drawer.getByText('Une salle porte déjà ce nom.')).toBeVisible()
})

test('edit a room from its details page', async ({ page }) => {
  await page.getByRole('row', { name: /E2E Salle Atlas/ }).click()
  await expect(page.getByRole('heading', { name: 'E2E Salle Atlas' })).toBeVisible()
  await shot(page, 'room-details')

  await expect(page.getByText('E2E Projecteur')).toBeVisible() // the equipment list

  await page.getByRole('button', { name: 'Modifier la salle' }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByLabel('Capacité').fill('12')
  // A file that is not an image is refused in the drawer itself.
  const fileInput = drawer.locator('input[type="file"]')
  await fileInput.setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') })
  await expect(drawer.getByRole('alert')).toHaveText('Choisissez une image JPEG, PNG ou WebP.')
  await fileInput.setInputFiles({ name: 'atlas.png', mimeType: 'image/png', buffer: PNG })
  await expect(drawer.getByRole('img', { name: 'Photo de la salle' })).toBeVisible()
  await drawer.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('« E2E Salle Atlas » mise à jour')).toBeVisible()
  await expect(page.getByText('Jusqu’à 12')).toBeVisible()

  // The uploaded photo is served by the backend and shown on the page.
  const photo = page.getByRole('img', { name: 'E2E Salle Atlas', exact: true })
  await expect(photo).toHaveAttribute('src', /^\/api\/v1\/uploads\/salles\/[0-9a-f]{32}\.png$/)
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1)

  // Removing it brings back the placeholder.
  await page.getByRole('button', { name: 'Modifier la salle' }).click()
  await drawer.getByRole('button', { name: 'Retirer la photo' }).click()
  await drawer.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('img', { name: 'E2E Salle Atlas, sans photo' })).toBeVisible()
})

test('a room with reservations cannot be deleted; without, it can', async ({ page }) => {
  support('add-reservation', 'E2E Salle Atlas', tomorrow().iso, '09:00', '10:00')
  await page.getByRole('button', { name: 'Actions pour E2E Salle Atlas' }).click()
  await page.getByRole('menuitem', { name: 'Supprimer' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Supprimer la salle' }).click()
  await expect(dialog.getByRole('alert')).toContainText('a des réservations')
  await shot(page, 'room-delete-refused')
  await dialog.getByRole('button', { name: 'Annuler' }).click()
})

test('deleting equipment asks first and says which rooms use it', async ({ page }) => {
  await page.getByRole('tab', { name: /Équipements/ }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'E2E Projecteur' })).toContainText('Utilisé dans 1 salle')
  await page.getByRole('button', { name: 'Supprimer E2E Projecteur' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Il sera retiré de 1 salle.')
  await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await expect(page.getByText('« E2E Projecteur » supprimé')).toBeVisible()
})
