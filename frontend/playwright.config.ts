// End-to-end tests against the real backend and the local MySQL (see e2e/support.py for the
// data they create and delete). Run: npm run e2e
import { defineConfig, devices } from '@playwright/test'
import { OUTBOX, SMTP_PORT } from './e2e/helpers'

const BACKEND_PORT = 8001
const FRONTEND_PORT = 5174

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1, // tests share one database
  timeout: 30_000,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Africa/Tunis',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: `node e2e/smtp-sink.mjs ${SMTP_PORT} "${OUTBOX}"`,
      port: SMTP_PORT,
      reuseExistingServer: false,
    },
    {
      command: `"../backend/venv/Scripts/python" -m uvicorn app.main:app --app-dir ../backend --env-file ../backend/.env --port ${BACKEND_PORT}`,
      url: `http://localhost:${BACKEND_PORT}/docs`,
      // These win over backend/.env: the e2e backend mails the local sink, never a real inbox,
      // and uses the default rules whatever your .env says.
      env: {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(SMTP_PORT),
        SMTP_STARTTLS: 'false',
        SMTP_USER: 'e2e',
        SMTP_PASSWORD: 'e2e',
        SMTP_FROM: 'Calma e2e <e2e@calma-e2e.tn>',
        BUFFER_MINUTES: '15', // the search and booking specs count on a 15-minute gap
      },
      // Never reuse a backend you started yourself: it would send real emails.
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort --bypass-lock`, // may run beside your own dev server
      url: `http://localhost:${FRONTEND_PORT}`,
      env: { API_URL: `http://localhost:${BACKEND_PORT}` },
      reuseExistingServer: true,
    },
  ],
})
