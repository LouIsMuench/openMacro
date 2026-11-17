import { defineConfig, devices } from '@playwright/test'

/**
 * Browser smoke tests: open the production build in a real (current) Chromium at phone size and click
 * through every screen. Catches crashes that unit tests can't see (e.g. a white screen on startup).
 *
 *   npm run build && npm run test:e2e
 */
const port = 4173

/**
 * One fixed time zone for the browser and the test process (date helpers in e2e/fixtures.ts compute "today" in
 * Node). Europe/Berlin rather than UTC: the app's users live there, and a zone off UTC makes local-date bugs
 * (`toISOString()` around midnight) reproducible instead of hiding them. Workers inherit TZ from this process.
 */
// The e2e/visual.spec.ts-snapshots/*-linux.png baselines must be regenerated in the CI container under this zone.
const timezoneId = 'Europe/Berlin'
process.env.TZ = timezoneId

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}/`,
    ...devices['Pixel 7'],
    locale: 'en-US',
    timezoneId,
    // The app follows the system theme; tests (and screenshot baselines) use dark unless a test sets light.
    colorScheme: 'dark',
    // Content checks don't wait for page slides; tests that are about motion opt back in (test.use).
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium-mobile',
      // A fake microphone (a beep) for the speech tests; permissions are granted per test.
      use: { browserName: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
        url: `http://127.0.0.1:${port}/`,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
