import { randomBytes } from 'node:crypto'
import { MANAGER_EMAIL, support } from './helpers'

/** Fresh e2e manager with a random password (kept in memory only). The client signs up via the UI. */
export default function globalSetup() {
  process.env.E2E_PASSWORD = randomBytes(18).toString('base64url')
  support('cleanup') // leftovers from an interrupted run
  support('create-manager', MANAGER_EMAIL)
}
