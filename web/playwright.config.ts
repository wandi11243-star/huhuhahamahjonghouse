import { defineConfig } from '@playwright/test'

// Uji alur penuh lewat browser sungguhan. Dijalankan oleh scripts/e2e.ps1 (API e2e di :8001, Nuxt di :3100).
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 360_000,
  workers: 1,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: { actionTimeout: 30_000, baseURL: process.env.BASE ?? 'http://127.0.0.1:3100', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  outputDir: './test-results',
})
