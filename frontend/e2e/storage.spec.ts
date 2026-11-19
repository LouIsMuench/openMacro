import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, readState, test, writeState } from './fixtures'

/** Every key in the app's IndexedDB store (idb-keyval `keyval-store` / `keyval`). */
const storedKeys = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('keyval-store')
        open.onupgradeneeded = () => open.result.createObjectStore('keyval')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const req = open.result.transaction('keyval').objectStore('keyval').getAllKeys()
          req.onsuccess = () => {
            open.result.close()
            resolve(req.result.map(String))
          }
        }
      }),
  )

test('data from a newer app version: blocking screen instead of onboarding, nothing is written', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('button', { name: /^Start fresh/ })).toBeVisible()
  // As left behind by a newer openMacro (after going back to an older version).
  const stored = {
    version: 999,
    state: {
      schemaVersion: 999,
      updatedAt: 1,
      initialized: true,
      days: {},
      foodLogs: [],
      settings: { syncMode: 'server', serverUrl: 'https://pi.example/api', syncToken: 'secret-token', theme: 'dark' },
    },
  }
  await writeState(page, stored)
  await page.reload()

  const screen = page.getByTestId('storage-blocked')
  await expect(screen.getByText('Your data is from a newer version of openMacro. Please update the app – nothing has been changed.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Start fresh/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Restore a backup/ })).toHaveCount(0)
  await expect(page.locator('nav')).toHaveCount(0)
  await expect(screen.getByRole('button')).toHaveText(['Try again', 'Export stored data'])

  // The export hands out the stored value as it is (read-only), only without the sync token and server URL.
  const download = page.waitForEvent('download')
  await screen.getByRole('button', { name: 'Export stored data' }).click()
  const file = await (await download).path()
  const { serverUrl: _url, syncToken: _token, ...shared } = stored.state.settings
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ ...stored, state: { ...stored.state, settings: shared } })

  // "Try again" starts over: still blocked, the stored value untouched, no other key written.
  await screen.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByTestId('storage-blocked')).toBeVisible()
  await page.waitForTimeout(500) // writes would land about 300 ms after a change
  expect(await readState(page)).toEqual(stored)
  expect(await storedKeys(page)).toEqual(['openmacro_state_v1'])
})
