// US 1.1 register · US 1.2 login · protected routes · role-based access.
import { expect, test } from '@playwright/test'
import { CLIENT_EMAIL, lastCode, login, logout, MANAGER_EMAIL, password, shot } from './helpers'

test('a visitor registers, confirms the emailed code and lands on the Explorer', async ({ page }) => {
  await page.goto('/register')
  await page.getByRole('button', { name: 'Créer mon compte' }).click()
  await expect(page.getByText('Choisissez un profil')).toBeVisible() // validation first
  await shot(page, 'register-validation')

  await page.getByLabel('Prénom').fill('Amira')
  await page.getByRole('textbox', { name: /^Nom/ }).fill('E2E')
  await page.getByLabel('Email').fill(CLIENT_EMAIL)
  await page.getByLabel('Mot de passe').fill(password())
  await page.getByRole('radio', { name: 'Étudiant' }).check()
  await page.getByRole('button', { name: 'Créer mon compte' }).click()

  await expect(page.getByRole('heading', { name: 'Vérifiez votre email' })).toBeVisible()
  await shot(page, 'verify-email')
  // Not verified yet: login is refused and leads back to the code page.
  await page.getByRole('link', { name: 'Retour à la connexion' }).click()
  await page.getByLabel('Email').fill(CLIENT_EMAIL)
  await page.getByLabel('Mot de passe').fill(password())
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page.getByRole('heading', { name: 'Vérifiez votre email' })).toBeVisible()

  await page.getByLabel('Code de vérification').first().pressSequentially('000000')
  await expect(page.getByRole('alert')).toContainText('Code incorrect.')

  await page.getByLabel('Code de vérification').first().pressSequentially(await lastCode(CLIENT_EMAIL))
  await expect(page.getByRole('form', { name: 'Rechercher une salle' })).toBeVisible()
  await expect(page.getByText('Email vérifié. Bienvenue !')).toBeVisible()
})

test('registering twice with the same email is refused on the email field', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel('Prénom').fill('Amira')
  await page.getByRole('textbox', { name: /^Nom/ }).fill('E2E')
  await page.getByLabel('Email').fill(CLIENT_EMAIL)
  await page.getByLabel('Mot de passe').fill(password())
  await page.getByRole('radio', { name: 'Développeur' }).check()
  await page.getByRole('button', { name: 'Créer mon compte' }).click()
  await expect(page.getByText('Un compte existe déjà avec cet email')).toBeVisible()
})

test('a wrong password shows an error and no session', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(CLIENT_EMAIL)
  await page.getByLabel('Mot de passe').fill('not-the-password')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page.getByRole('alert')).toContainText('Email ou mot de passe incorrect')
  await shot(page, 'login-error')
  expect(await page.evaluate(() => sessionStorage.getItem('calma.token'))).toBeNull()
})

test('protected pages send a visitor to login, then back after login', async ({ page }) => {
  await page.goto('/salles/999999')
  await expect(page.getByRole('heading', { name: 'Se connecter' })).toBeVisible()
  await page.getByLabel('Email').fill(CLIENT_EMAIL)
  await page.getByLabel('Mot de passe').fill(password())
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/\/salles\/999999$/)
  await expect(page.getByText('Cette salle n’existe pas ou a été supprimée')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mon compte' })).toContainText('Amira')
})

test('a client cannot reach room management, in the UI or the API', async ({ page }) => {
  await login(page, CLIENT_EMAIL)
  const nav = page.getByRole('navigation', { name: 'Navigation principale' })
  await expect(nav.getByRole('link', { name: 'Explorer' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Salles' })).toHaveCount(0)

  await page.goto('/salles')
  await expect(page.getByRole('form', { name: 'Rechercher une salle' })).toBeVisible()

  const token = await page.evaluate(() => sessionStorage.getItem('calma.token'))
  const response = await page.request.post('/api/v1/salles', {
    headers: { Authorization: `Bearer ${token}` },
    data: { name: 'E2E Interdit', type: 'GROUP', capacity: 2, hourly_rate: '1', daily_rate: '1' },
  })
  expect(response.status()).toBe(403)
})

test('the manager sees room management; logout ends the session', async ({ page }) => {
  await login(page, MANAGER_EMAIL)
  // The manager lands on the dashboard; the menu also leads to the rooms.
  await expect(page.getByRole('heading', { name: 'Aujourd’hui, salle par salle' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'Salles', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Salles', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Mon compte' }).click()
  await expect(page.getByRole('menu')).toContainText(MANAGER_EMAIL)
  await shot(page, 'account-menu')
  await page.keyboard.press('Escape')
  await logout(page)
  await page.goto('/salles')
  await expect(page.getByRole('heading', { name: 'Se connecter' })).toBeVisible()
})
