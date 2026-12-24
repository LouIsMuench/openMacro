import { test as base, expect, type Locator, type Page } from '@playwright/test'

export { expect }

/**
 * `test` whose page fails the test on
 * - any JavaScript or console error (network failures — offline CI, aborted requests — are not app bugs),
 * - any request to an AI provider (`…/chat/completions`, `…/models`) the test itself did not intercept: with the AI
 *   module off (every test that does not switch it on) the app must never call one (R38),
 * - any request to Open Food Facts the test did not intercept (no test reaches the real network),
 * - any native dialog (`alert` / `confirm` / `prompt`): the app asks in its own sheets (`ConfirmSheet`).
 * Playwright runs the most recently registered matching route first, so a test's own `page.route` (registered
 * after this fixture) answers before these guards; they only see what no test route handled.
 */
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors: string[] = []
    const own = baseURL ? new URL(baseURL).origin : null
    // Chat completions anywhere (also the self-hosted /api/ai route); a model list only on another origin, so an
    // app route of its own ending in /models is not taken for a provider call.
    const aiCall = (url: URL) => /\/chat\/completions$/.test(url.pathname) || (/\/models$/.test(url.pathname) && url.origin !== own)
    await page.route(aiCall, (route) => {
      errors.push(`unexpected AI request: ${route.request().url()}`)
      return route.abort()
    })
    await page.route(/^https?:\/\/([^/]+\.)?openfoodfacts\.(org|net)\//, (route) => {
      errors.push(`unexpected Open Food Facts request: ${route.request().url()}`)
      return route.abort()
    })
    page.on('dialog', (d) => {
      errors.push(`native dialog (${d.type()}): ${d.message()}`)
      void d.dismiss()
    })
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|net::ERR_|openfoodfacts/i.test(m.text())) errors.push(`console: ${m.text()}`)
    })
    await use(page)
    expect(errors, errors.join('\n')).toEqual([])
  },
})

/**
 * Local calendar date (YYYY-MM-DD) `offsetDays` from `from` (default: now). The test process and the browser run
 * in the same fixed time zone (playwright.config.ts), so this is the date the app shows.
 */
export function localIso(offsetDays = 0, from: Date = new Date()) {
  const d = new Date(from)
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A Wednesday at noon: yesterday and tomorrow are in the same Monday-based week (week strip, week list). */
export const MIDWEEK = new Date('2026-11-11T12:00:00')

/** 90 days of plausible synthetic history, written straight into the app's IndexedDB store. */
export function syntheticState(today: Date = new Date(), { backedUp = true }: { backedUp?: boolean } = {}) {
  const days: Record<string, unknown> = {}
  const foodLogs: unknown[] = []
  const N = 90
  for (let i = 0; i < N; i++) {
    const date = localIso(-(N - 1 - i), today)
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
      lastLogged: localIso(0, today),
      per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7, fiber: 10 },
      micros100g: { 'Sodium (mg)': 5, 'Iron (mg)': 4.2 },
      defaultServing: { label: 'g', qty: 80, grams: 80 },
    },
    {
      id: 'milk',
      name: 'Milch 1,5 %',
      logCount: 30,
      lastLogged: localIso(0, today),
      per100g: { calories: 47, protein: 3.4, carbs: 4.8, fat: 1.5 },
      portions: [{ label: 'ml', grams: 1.03 }],
      defaultServing: { label: 'ml', qty: 250, grams: 257.5 },
    },
    {
      id: 'toast',
      name: 'Toast',
      logCount: 20,
      lastLogged: localIso(0, today),
      per100g: { calories: 260, protein: 8, carbs: 47, fat: 3 },
      portions: [{ label: 'portion', grams: 37.5 }],
      defaultServing: { label: 'portion', qty: 2, grams: 75 },
    },
  ]
  const start = localIso(-(N - 1), today)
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

/** The app's persisted store: IndexedDB `keyval-store` / `keyval`, key `openmacro_state_v1`, a JSON `{ state, version }`. */
export interface PersistedState {
  state: Record<string, unknown> & { days: Record<string, { scaleWeight: number | null; workoutSummary?: { volumeKg: number } }> }
  version: number
}

/** Writes the persisted store (as the app would on its next start; reload to load it). */
export async function writeState(page: Page, payload: unknown) {
  await page.evaluate(async (json) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('keyval-store')
      open.onupgradeneeded = () => open.result.createObjectStore('keyval')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const tx = open.result.transaction('keyval', 'readwrite')
        tx.objectStore('keyval').put(json, 'openmacro_state_v1')
        tx.oncomplete = () => {
          open.result.close()
          resolve()
        }
      }
    })
  }, JSON.stringify(payload))
}

/** Reads the persisted store (what the app saved; writes land about 300 ms after the change). */
export async function readState(page: Page): Promise<PersistedState | null> {
  const raw = await page.evaluate(
    () =>
      new Promise<string | null>((resolve, reject) => {
        const open = indexedDB.open('keyval-store')
        open.onupgradeneeded = () => open.result.createObjectStore('keyval')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const req = open.result.transaction('keyval').objectStore('keyval').get('openmacro_state_v1')
          req.onsuccess = () => {
            open.result.close()
            resolve((req.result as string | undefined) ?? null)
          }
          req.onerror = () => reject(req.error)
        }
      }),
  )
  return raw == null ? null : (JSON.parse(raw) as PersistedState)
}

/** Reads the stored error log (own key, store/errorLog); its writes also land after the change, not with it. */
export async function readErrorLog(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('keyval-store')
        open.onupgradeneeded = () => open.result.createObjectStore('keyval')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const req = open.result.transaction('keyval').objectStore('keyval').get('openmacro_errors_v1')
          req.onsuccess = () => {
            open.result.close()
            resolve(((req.result as { message?: string }[] | undefined) ?? []).map((e) => e.message ?? ''))
          }
          req.onerror = () => reject(req.error)
        }
      }),
  )
}

export async function seed(page: Page, today?: Date, opts?: { backedUp?: boolean }) {
  await page.goto('./')
  await writeState(page, syntheticState(today, opts))
  await page.reload()
  await expect(page.locator('nav')).toBeVisible()
}

/**
 * Seed with the clock fixed at noon of {@link MIDWEEK}: a test that uses an hour row ("Log food at 18:00") or
 * "today" starts from it, so what it sees does not depend on the time of day it runs at ("today", the logger's time
 * chip, the hour rows, what is left of the day).
 */
export async function seedAtNoon(page: Page, opts?: { backedUp?: boolean }) {
  await page.clock.setFixedTime(MIDWEEK)
  await seed(page, MIDWEEK, opts)
}

/**
 * Types on the in-app numpad as a person does: tap the field, wait for the pad, press its keys, close it with
 * "Done". Digits, "." / "," (the decimal key), "×" and "÷"; an empty `text` clears the field ("C").
 * The first key replaces the field's value (the pad selects it on tap).
 */
export async function typeOnPad(field: Locator, text: string) {
  const pad = field.page().getByTestId('numpad')
  await field.click()
  await expect(pad).toBeVisible()
  const keys =
    text === ''
      ? ['Clear']
      : [...text].map((ch) => (/\d/.test(ch) ? ch : { '.': 'Decimal separator', ',': 'Decimal separator', '×': 'Multiply', '÷': 'Divide' }[ch]))
  for (const k of keys) {
    if (!k) throw new Error(`typeOnPad: no key for "${text}"`)
    await pad.getByRole('button', { name: k, exact: true }).click()
  }
  await pad.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(pad).toHaveCount(0)
}

/** Touch input through CDP (real touch events, as on a phone). */
export async function touch(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
}

/** A fast horizontal touch swipe from `from` by `dx` px (optionally drifting `dy`), in `steps` moves. */
export async function swipe(page: Page, from: { x: number; y: number }, dx: number, { dy = 0, steps = 6 }: { dy?: number; steps?: number } = {}) {
  const t = await touch(page)
  await t('touchStart', from.x, from.y)
  for (let i = 1; i <= steps; i++) await t('touchMove', from.x + (dx * i) / steps, from.y + (dy * i) / steps)
  await t('touchEnd', from.x + dx, from.y + dy)
}

/** Centre of an element (after scrolling it into the middle of the screen). */
export async function centre(target: Locator) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const b = (await target.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

/** Long press with the mouse (pointer held `ms`, then released). */
export async function longPress(target: Locator, ms = 650) {
  const page = target.page()
  const b = (await target.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
}

/** In the logger's scanner: the code typed into the barcode field (no camera in CI), then "Search". */
export async function scanBarcode(logger: Locator, code: string) {
  await logger.getByLabel('Barcode', { exact: true }).fill(code)
  await logger.getByRole('button', { name: 'Search', exact: true }).click()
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
  await longPress(plusButton(page))
  await page.getByRole('dialog', { name: 'Quick actions' }).getByRole('button', { name }).click()
}

/** The food log's week strip: one pill per day of the shown week. */
export const dayPill = (page: Page, date: string) => page.getByTestId('week-strip').locator(`[data-date="${date}"]`)
/** Another day than the one shown, in the food log's week strip. */
export const otherDayPill = (page: Page) => page.getByTestId('week-strip').getByRole('button', { pressed: false }).first()

/** "⋯" on a food page in the logger, then one of its actions. */
export async function foodMenu(page: Page, name: string) {
  await page.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('dialog', { name: 'More actions' }).getByRole('button', { name, exact: true }).click()
}
