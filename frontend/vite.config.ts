/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin in development: the browser calls /api, Vite forwards it to FastAPI.
    // API_URL overrides the backend address, e.g. when port 8000 is taken.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:8000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // Form tests type many keystrokes; 5 s (the default) is too tight on a busy machine.
    testTimeout: 15_000,
    exclude: ['e2e/**', 'node_modules/**'], // e2e/ is Playwright's
  },
})
