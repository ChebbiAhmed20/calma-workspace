import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'

const BACKEND = path.resolve(import.meta.dirname, '../../backend')
const PYTHON = path.join(BACKEND, 'venv', 'Scripts', 'python.exe')

/** Runs e2e/support.py in backend/ (it reads backend/.env). */
export function support(...args: string[]) {
  return execFileSync(PYTHON, [path.resolve(import.meta.dirname, 'support.py'), ...args], {
    cwd: BACKEND,
    env: process.env,
    encoding: 'utf-8',
  })
}

export const MANAGER_EMAIL = 'e2e-manager@calma-e2e.tn'
export const CLIENT_EMAIL = 'e2e-client@calma-e2e.tn'
export const PARTICIPANT_EMAIL = 'e2e-participant@calma-e2e.tn' // made by support.py create-client
/** The local SMTP sink (e2e/smtp-sink.mjs) writes every email the backend sends here. */
export const SMTP_PORT = 2525
export const OUTBOX = path.join(os.tmpdir(), 'calma-e2e-outbox.jsonl')

/** The code in the last email sent to this address (the subject starts with it). */
export async function lastCode(email: string) {
  let code: string | undefined
  await expect
    .poll(() => {
      const mails = readFileSync(OUTBOX, 'utf-8').trim().split('\n').filter(Boolean)
      const last = mails.map((m) => JSON.parse(m)).findLast((m) => m.to.includes(email))
      code = last?.message.match(/^Subject: (\d{6}) /m)?.[1]
      return code
    })
    .toBeTruthy()
  return code!
}

/** How many emails the backend has sent to this address so far. */
export function mailCount(email: string) {
  return readFileSync(OUTBOX, 'utf-8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .filter((m) => JSON.parse(m).to.includes(email)).length
}

/** Random per run, created in global-setup, never written to disk. */
export const password = () => process.env.E2E_PASSWORD!

export async function login(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe').fill(password())
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page.getByRole('button', { name: 'Mon compte' })).toBeVisible() // the top bar, any role
}

/** Logs out from the account menu in the top bar. */
export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Mon compte' }).click()
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click()
  await expect(page.getByRole('heading', { name: 'Se connecter' })).toBeVisible()
}

/** Types "HH:MM" into a time field (the hours box moves on to the minutes by itself). */
export async function setTime(page: Page, label: string, time: string) {
  await page.getByLabel(label).click()
  await page.keyboard.type(time.replace(':', ''))
}

/** Fills the Explorer search pill for tomorrow and searches. */
export async function search(page: Page, start: string, end: string, people = '2') {
  await page.getByRole('button', { name: /Quand/ }).click()
  await page.getByRole('button', { name: tomorrow().label, exact: true }).click()
  await setTime(page, 'Arrivée', start)
  await setTime(page, 'Départ', end)
  await page.getByRole('textbox', { name: 'Personnes' }).fill(people)
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page.getByRole('heading', { name: /libres?$/ })).toBeVisible()
}

/** A room card in the Explorer grid. */
export const card = (page: Page, name: string) => page.getByRole('link', { name, exact: true })

/** Mantine Select: open it and click the option in its own list. */
export async function pick(page: Page, label: string | RegExp, option: string) {
  const field = page.getByRole('combobox', { name: label, exact: true })
  await field.click()
  const listId = await field.getAttribute('aria-controls')
  await page.locator(`[id="${listId}"]`).getByRole('option', { name: option, exact: true }).click()
}

/** Tomorrow as YYYY-MM-DD and as the calendar's aria-label ("6 décembre 2026"). */
export function tomorrow() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const label = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  return { iso, label }
}

export async function shot(page: Page, name: string) {
  await page.waitForTimeout(250) // let transitions settle
  await page.screenshot({ path: `e2e/screenshots/${name}.png`, fullPage: true })
}

/** No horizontal scrolling on the page (responsive check). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
}
