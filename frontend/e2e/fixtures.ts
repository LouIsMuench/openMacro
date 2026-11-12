import { test as base, expect, type Page } from '@playwright/test'

export { expect }

/**
 * `test` whose page fails the test on any JavaScript or console error
 * (network failures — offline CI, Open Food Facts — are not app bugs), and on any request to an AI provider that
 * the test itself did not intercept: with the AI module off (every test that does not switch it on) the app must
 * never call one (R38). Tests that use AI register their own `page.route`, which takes precedence.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = []
    await page.route(/\/chat\/completions(\?|$)/, (route) => {
      errors.push(`unexpected AI request: ${route.request().url()}`)
      return route.abort()
    })
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|net::ERR_|openfoodfacts/i.test(m.text())) errors.push(`console: ${m.text()}`)
    })
    await use(page)
    expect(errors, errors.join('\n')).toEqual([])
  },
})

export const iso = (d: Date) => d.toISOString().slice(0, 10)

/** 90 days of plausible synthetic history, written straight into the app's IndexedDB store. */
export function syntheticState(today: Date = new Date(), { backedUp = true }: { backedUp?: boolean } = {}) {
  const days: Record<string, unknown> = {}
  const foodLogs: unknown[] = []
  const N = 90
  for (let i = 0; i < N; i++) {
    const d = new Date(today.getTime() - (N - 1 - i) * 86_400_000)
    const date = iso(d)
    const logged = i % 7 !== 6 // one unlogged day per week
    days[date] = {
      date,
      scaleWeight: i % 3 === 2 ? null : Math.round((90 - i * 0.04 + Math.sin(i) * 0.4) * 100) / 100,
      fatPercent: i % 7 === 0 ? 22 - i * 0.02 : null,
      steps: 6000 + (i % 5) * 1200,
      calories: logged ? 2200 + (i % 4) * 60 : null,
      protein: logged ? 165 : null,
      carbs: logged ? 220 : null,
      fat: logged ? 70 : null,
      isPartial: false,
    }
    if (i >= N - 3) {
      foodLogs.push(
        {
          id: `l${i}a`,
          foodId: 'oats',
          date,
          time: '08:00',
          foodName: 'Haferflocken',
          servingSize: 'g',
          servingQty: 80,
          servingWeightG: 1,
          calories: 298,
          protein: 11,
          carbs: 47,
          fat: 5,
          fiber: 8,
          micros: { 'Sodium (mg)': 4, 'Iron (mg)': 3.4 },
        },
        {
          id: `l${i}b`,
          foodId: 'milk',
          date,
          time: '08:00',
          foodName: 'Milch 1,5 %',
          servingSize: 'ml',
          servingQty: 250,
          servingWeightG: 1.03,
          calories: 121,
          protein: 9,
          carbs: 12,
          fat: 4,
          micros: { 'Calcium (mg)': 310 },
        },
        {
          id: `l${i}c`,
          foodId: 'toast',
          date,
          time: '12:00',
          foodName: 'Toast',
          servingSize: 'portion',
          servingQty: 2,
          servingWeightG: 37.5,
          calories: 195,
          protein: 6,
          carbs: 35,
          fat: 2,
          micros: {},
        },
      )
    }
  }
  const foods = [
    {
      id: 'oats',
      name: 'Haferflocken',
      logCount: 40,
      lastLogged: iso(today),
      per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7, fiber: 10 },
      micros100g: { 'Sodium (mg)': 5, 'Iron (mg)': 4.2 },
      defaultServing: { label: 'g', qty: 80, grams: 80 },
    },
    {
      id: 'milk',
      name: 'Milch 1,5 %',
      logCount: 30,
      lastLogged: iso(today),
      per100g: { calories: 47, protein: 3.4, carbs: 4.8, fat: 1.5 },
      portions: [{ label: 'ml', grams: 1.03 }],
      defaultServing: { label: 'ml', qty: 250, grams: 257.5 },
    },
    {
      id: 'toast',
      name: 'Toast',
      logCount: 20,
      lastLogged: iso(today),
      per100g: { calories: 260, protein: 8, carbs: 47, fat: 3 },
      portions: [{ label: 'portion', grams: 37.5 }],
      defaultServing: { label: 'portion', qty: 2, grams: 75 },
    },
  ]
  const start = iso(new Date(today.getTime() - (N - 1) * 86_400_000))
  return {
    state: {
      schemaVersion: 1,
      initialized: true,
      source: 'backup',
      profile: { sex: 'male', ageYears: 32, heightCm: 182, activity: 'moderate' },
      startDate: start,
      initialTdee: 2650,
      initialTrendWeight: null,
      days,
      foodLogs,
      foods,
      targets: null,
      goals: [{ start, end: null, startWeight: 90, rate: -0.5, goalWeight: 84 }],
      settings: {
        showAllHours: true,
        syncMode: 'local',
        serverUrl: '/api',
        syncToken: '',
        goalRatePctPerWeek: -0.5,
        proteinGPerKg: 2.2,
        fatCalorieShare: 0.25,
        algorithm: {},
        ...(backedUp ? { lastBackupAt: today.getTime() } : {}),
      },
      updatedAt: Date.now(),
    },
    version: 1,
  }
}

export async function seed(page: Page, today?: Date, opts?: { backedUp?: boolean }) {
  await page.goto('./')
  await page.evaluate(
    async (payload) => {
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('keyval-store')
        open.onupgradeneeded = () => open.result.createObjectStore('keyval')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('keyval', 'readwrite')
          tx.objectStore('keyval').put(payload, 'openmacro_state_v1')
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      })
    },
    JSON.stringify(syntheticState(today, opts)),
  )
  await page.reload()
  await expect(page.locator('nav')).toBeVisible()
}

export const tab = (page: Page, name: string) => page.locator('nav button', { hasText: name }).click()
export const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).click()
/** Closes the open sheet: its "✕", or Escape on a logger sub-page (there the button top left is "‹"). */
export async function closeSheet(page: Page) {
  await page.getByRole('dialog').last().waitFor()
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close' })
  if (await close.count()) await close.click()
  else await page.keyboard.press('Escape')
}

/** "+" in the dock: opens the logger. */
export const plusButton = (page: Page) => page.locator('nav').getByRole('button', { name: /^Log food/ })
/** Long press on "+" (quick actions), then pick one of them. */
export async function quickAction(page: Page, name: 'Scan barcode' | 'Quick entry' | 'Weight') {
  const box = (await plusButton(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(650)
  await page.mouse.up()
  await page.getByRole('dialog', { name: 'Quick actions' }).getByRole('button', { name }).click()
}

/** "⋯" on a food page in the logger, then one of its actions. */
export async function foodMenu(page: Page, name: string) {
  await page.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('dialog', { name: 'More actions' }).getByRole('button', { name, exact: true }).click()
}
