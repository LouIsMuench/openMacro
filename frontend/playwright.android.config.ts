import { defineConfig } from '@playwright/test'

/**
 * Tests of the real Android app (debug build, package io.github.louismuench.openmacro.test) on an emulator or a phone:
 * Playwright reaches the app's WebView through adb, so native plugins, the hardware back button and app resume run
 * for real — the things the browser tests (playwright.config.ts) cannot see.
 *
 *   scripts/test-apk.sh            (local: phone with USB debugging or a running emulator)
 *   CI: .github/workflows/android-e2e.yml (emulator on GitHub Actions)
 */
export default defineConfig({
  testDir: './e2e-android',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1, // one device
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-android' }]] : 'list',
  outputDir: 'test-results-android',
})
