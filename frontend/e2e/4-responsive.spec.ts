// Screenshots of every page at two desktop sizes (the app is desktop-only for now), with an overflow check.
import { expect, test } from '@playwright/test'
import { CLIENT_EMAIL, expectNoHorizontalOverflow, login, logout, MANAGER_EMAIL, shot } from './helpers'

const SIZES = {
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1280, height: 800 },
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`pages at ${size} size`, async ({ page }) => {
    await page.setViewportSize(viewport)

    await page.goto('/login')
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-login`)

    await page.goto('/register')
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-register`)

    await login(page, CLIENT_EMAIL)
    await expect(page.getByRole('link', { name: 'E2E Salle Atlas', exact: true })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-explore`)

    await page.getByRole('link', { name: 'E2E Salle Atlas', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'E2E Salle Atlas' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-room`)

    await page.getByRole('link', { name: 'Mes réservations' }).click()
    await expect(page.getByRole('heading', { name: 'Mes réservations' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-my-reservations`)
    await logout(page)

    await login(page, MANAGER_EMAIL)
    await expect(page.getByRole('list', { name: 'Réservations de E2E Salle Atlas' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-dashboard`)

    await page.getByRole('link', { name: 'Salles', exact: true }).click()
    await expect(page.getByText('E2E Salle Atlas').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-rooms`)

    await page.getByRole('button', { name: 'Nouvelle salle' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await shot(page, `${size}-room-drawer`)
    await page.keyboard.press('Escape')

    await page.getByText('E2E Salle Atlas').first().click()
    await expect(page.getByRole('heading', { name: 'E2E Salle Atlas' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await shot(page, `${size}-room-manager`)
  })
}
