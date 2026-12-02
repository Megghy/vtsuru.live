import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    headless: true,
    channel: process.env.CI ? undefined : 'chrome',
    viewport: { width: 1280, height: 720 },
  },
})
