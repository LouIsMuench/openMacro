import { expect, test, type Page } from '@playwright/test'

/**
 * Smoke tests in a real browser: every screen must render without a JavaScript error.
 * Uses only synthetic data (no private exports in CI).
 */

const errors: string[] = []

test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    // Network failures (offline CI, Open Food Facts) are not app bugs.
    if (m.type() === 'error' && !/Failed to load resource|net::ERR_|openfoodfacts/i.test(m.text())) errors.push(`console: ${m.text()}`)
  })
})

test.afterEach(() => {
  expect(errors, errors.join('\n')).toEqual([])
})

const iso = (d: Date) => d.toISOString().slice(0, 10)

/** 90 days of plausible synthetic history, written straight into the app's IndexedDB store. */
function syntheticState() {
  const today = new Date()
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
        { id: `l${i}a`, foodId: 'oats', date, time: '08:00', foodName: 'Haferflocken', servingSize: 'g', servingQty: 80, servingWeightG: 1, calories: 298, protein: 11, carbs: 47, fat: 5, fiber: 8, micros: { 'Sodium (mg)': 4, 'Iron (mg)': 3.4 } },
        { id: `l${i}b`, foodId: 'milk', date, time: '08:00', foodName: 'Milch 1,5 %', servingSize: 'ml', servingQty: 250, servingWeightG: 1.03, calories: 121, protein: 9, carbs: 12, fat: 4, micros: { 'Calcium (mg)': 310 } },
        { id: `l${i}c`, foodId: 'toast', date, time: '12:00', foodName: 'Toast', servingSize: 'portion', servingQty: 2, servingWeightG: 37.5, calories: 195, protein: 6, carbs: 35, fat: 2, micros: {} },
      )
    }
  }
  const foods = [
    { id: 'oats', name: 'Haferflocken', logCount: 40, lastLogged: iso(today), per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7, fiber: 10 }, micros100g: { 'Sodium (mg)': 5, 'Iron (mg)': 4.2 }, defaultServing: { label: 'g', qty: 80, grams: 80 } },
    { id: 'milk', name: 'Milch 1,5 %', logCount: 30, lastLogged: iso(today), per100g: { calories: 47, protein: 3.4, carbs: 4.8, fat: 1.5 }, portions: [{ label: 'ml', grams: 1.03 }], defaultServing: { label: 'ml', qty: 250, grams: 257.5 } },
    { id: 'toast', name: 'Toast', logCount: 20, lastLogged: iso(today), per100g: { calories: 260, protein: 8, carbs: 47, fat: 3 }, portions: [{ label: 'portion', grams: 37.5 }], defaultServing: { label: 'portion', qty: 2, grams: 75 } },
  ]
  const start = iso(new Date(today.getTime() - (N - 1) * 86_400_000))
  return {
    state: {
      schemaVersion: 1, initialized: true, source: 'backup',
      profile: { sex: 'male', ageYears: 32, heightCm: 182, activity: 'moderate' },
      startDate: start, initialTdee: 2650, initialTrendWeight: null,
      days, foodLogs, foods, targets: null,
      goals: [{ start, end: null, startWeight: 90, rate: -0.5, goalWeight: 84 }],
      settings: { syncMode: 'local', serverUrl: '/api', syncToken: '', goalRatePctPerWeek: -0.5, proteinGPerKg: 2.2, fatCalorieShare: 0.25, algorithm: {} },
      updatedAt: Date.now(),
    },
    version: 1,
  }
}

async function seed(page: Page) {
  await page.goto('./')
  await page.evaluate(async (payload) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('keyval-store')
      open.onupgradeneeded = () => open.result.createObjectStore('keyval')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const tx = open.result.transaction('keyval', 'readwrite')
        tx.objectStore('keyval').put(payload, 'openmacro_state_v1')
        tx.oncomplete = () => { open.result.close(); resolve() }
      }
    })
  }, JSON.stringify(syntheticState()))
  await page.reload()
  await expect(page.locator('nav')).toBeVisible()
}

const tab = (page: Page, name: string) => page.locator('nav button', { hasText: name }).click()
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).click()
const closeSheet = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

test('new user: onboarding and every tab', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'openMacro', exact: true })).toBeVisible()
  await page.getByLabel('Age').fill('30')
  await page.getByLabel('Height (cm)').fill('180')
  await page.getByLabel('Weight (kg)').fill('80')
  await page.getByRole('button', { name: /Let's go/ }).click()

  await expect(page.locator('nav')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'TODAY', exact: true })).toBeVisible()
  for (const t of ['Dashboard', 'Strategy', 'More', 'Food Log']) {
    await tab(page, t)
    await expect(page.locator('main')).toBeVisible()
  }
  // Shortcuts → search drawer → Quick Add log
  await page.locator('nav button[aria-label="Log"]').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Quick Add' }).click()
  await page.getByRole('tab', { name: 'Quick Add' }).click()
  await page.getByRole('dialog').getByText('Protein (g)').locator('..').locator('input').fill('30')
  await page.getByRole('dialog').getByRole('button', { name: /^Log \d+ kcal/ }).click()
  await expect(page.getByText('Quick Add').first()).toBeVisible()
})

test('existing history: dashboard, details, data managers, nutrients, strategy', async ({ page }) => {
  await seed(page)

  await tab(page, 'Dashboard')
  await expect(page.getByText('Weekly Nutrition')).toBeVisible()
  await page.getByRole('button', { name: 'Previous week' }).click()
  await page.getByRole('button', { name: 'Next week' }).click() // back to today for the food log below

  // Expenditure detail with every range / granularity / axis mode
  await page.getByRole('button', { name: /^Expenditure/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  for (const r of ['1W', '3M', 'All']) await page.getByRole('radio', { name: r }).click()
  for (const g of ['W', 'M', 'D']) await page.getByLabel('Group by').selectOption(g)
  await page.getByRole('button', { name: 'Expand axis' }).click()
  await page.getByRole('button', { name: /^Nutrition Data/ }).click()
  await expect(page.getByRole('heading', { name: 'Nutrition Data', exact: true })).toBeVisible()
  await page.locator('main .divide-y button').first().click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Incomplete' }).click()
  await closeSheet(page)
  await back(page)
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  await back(page)

  await page.getByRole('button', { name: /^Weight Trend/ }).first().click()
  await page.getByLabel('Group by').selectOption('W')
  await page.getByRole('button', { name: /^Scale Weight/ }).first().click()
  await page.getByRole('button', { name: 'Add weigh-in' }).click()
  await page.getByRole('dialog').getByLabel('Weight (kg)').fill('85.5')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await back(page)
  await back(page)

  await page.getByRole('button', { name: 'See all' }).first().click()
  await expect(page.getByRole('heading', { name: 'Nutrients', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Sodium/ }).click()
  await closeSheet(page)
  await back(page)
  await page.getByRole('button', { name: /^Body Fat/ }).click()
  await expect(page.getByRole('heading', { name: 'Body Metrics', exact: true })).toBeVisible()
  await back(page)

  // Food log: entry with a unit, switch unit
  await tab(page, 'Food Log')
  await page.getByRole('button', { name: 'Edit Toast' }).click()
  await page.getByRole('dialog').getByLabel('Unit Toast').selectOption('g')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(/Toast/).first()).toBeVisible()

  // Plate: search catalog, log
  await page.getByLabel('Log food at 18:00').click()
  await page.getByRole('dialog').locator('input[type=search]').fill('milch')
  await page.getByRole('dialog').locator('ul li button').first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Log', exact: true }).click()

  // Strategy: check-in and goal
  await tab(page, 'Strategy')
  await page.getByRole('button', { name: 'Check-In', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Run check-in' }).click()
  await page.getByRole('button', { name: 'Edit Goal' }).click()
  await closeSheet(page)

  // More: every settings page
  await tab(page, 'More')
  for (const p of ['Import Data', 'Backup', 'Storage & Sync', 'Algorithm', 'Device & Data']) {
    await page.getByRole('button', { name: new RegExp(`^${p}`) }).click()
    await expect(page.locator('header h1')).toHaveText(p)
    await back(page)
  }
})

test('browser back button closes sheets and pages before leaving', async ({ page }) => {
  await seed(page)
  await tab(page, 'Dashboard')
  await page.getByRole('button', { name: /^Expenditure/ }).first().click()
  await page.getByRole('button', { name: /^Nutrition Data/ }).click()
  await page.locator('main .divide-y button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Nutrition Data', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'DASHBOARD', exact: true })).toBeVisible()
})

test('food detail page: units, impact, add to plate and log', async ({ page }) => {
  await seed(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: /^Toast/ }).first().click() // row → detail page
  await expect(dlg.getByText('Impact on Targets')).toBeVisible()
  await expect(dlg.getByRole('heading', { name: 'Carb Breakdown', exact: true })).toBeVisible()
  await dlg.getByRole('radio', { name: /^g$/ }).click()
  await expect(dlg.getByLabel('Amount')).toHaveValue('75') // 2 servings of 37.5 g → 75 g
  await dlg.getByLabel('Amount').fill('100')
  await expect(dlg.getByText('260', { exact: true })).toBeVisible() // kcal for 100 g
  await dlg.getByRole('button', { name: 'Add to Plate' }).click()
  await expect(dlg.getByText(/Plate · 1 food/)).toBeVisible()

  await dlg.getByRole('button', { name: /^Haferflocken/ }).first().click()
  await dlg.getByRole('button', { name: 'Log', exact: true }).click() // logs plate + this food
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const evening = page.locator('[data-hour="18"]')
  await expect(evening.getByText('Toast')).toBeVisible()
  await expect(evening.getByText('Haferflocken')).toBeVisible()
})

test('drag & drop moves an entry to another hour (mouse)', async ({ page }) => {
  await seed(page)
  const card = page.locator('[data-hour="12"] li').filter({ hasText: 'Toast' })
  // Centre the entry so the target hour is far from the auto-scroll edges.
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await card.boundingBox())!
  await page.mouse.move(box.x + 60, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(500) // long press
  const target = (await page.locator('[data-hour="13"]').boundingBox())!
  await page.mouse.move(box.x + 60, target.y + 15, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('[data-hour="13"]').getByText('Toast')).toBeVisible()
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0) // the release must not open the entry sheet
})

test('drag & drop with real touch events (long press, no scrolling)', async ({ page }) => {
  await seed(page)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const card = page.locator('[data-hour="08"], [data-hour="8"]').locator('li').filter({ hasText: 'Haferflocken' })
  const box = (await card.boundingBox())!
  const x = box.x + 60
  await touch('touchStart', x, box.y + box.height / 2)
  await page.waitForTimeout(500)
  const target = (await page.locator('[data-hour="10"]').boundingBox())!
  for (let y = box.y + box.height / 2; y <= target.y + 15; y += 12) await touch('touchMove', x, y)
  await touch('touchMove', x, target.y + 15)
  await touch('touchEnd', x, target.y + 15)
  await expect(page.locator('[data-hour="10"]').getByText('Haferflocken')).toBeVisible()
})

test('recipe builder, recipe actions (favorite, explode, edit, delete)', async ({ page }) => {
  await seed(page)
  page.on('dialog', (d) => void d.accept()) // confirm() for delete
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'Recipe', exact: true }).click()
  await expect(dlg.getByRole('heading', { name: 'Create Recipe' })).toBeVisible()
  await dlg.getByPlaceholder('Enter recipe name').fill('Toast Bowl')
  await dlg.getByLabel('Serving Quantity').fill('2')
  for (const q of ['toast', 'haferflocken']) {
    await dlg.getByRole('button', { name: 'Add ingredient' }).click()
    await dlg.locator('input[type=search]').fill(q)
    await dlg.locator('ul li button').first().click()
  }
  await expect(dlg.getByText('Weight of ingredients is 155 g')).toBeVisible() // 2 × 37.5 g toast + 80 g oats
  await expect(dlg.getByText('Per serving weight will be 77.5 g (sum of ingredients)')).toBeVisible()
  await dlg.getByRole('radio', { name: 'Recipe' }).click()
  await expect(dlg.getByText(/kcal per recipe/)).toBeVisible()
  await dlg.getByRole('button', { name: 'Create Recipe' }).click()
  await expect(dlg.getByText(/Plate · 1 food/)).toBeVisible()

  // Detail page of the new recipe: actions
  await dlg.locator('input[type=search]').fill('toast bowl')
  await dlg.getByRole('button', { name: /^Toast Bowl/ }).first().click()
  await expect(dlg.getByText('Ingredients', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Favorite' }).click()
  await expect(dlg.getByRole('button', { name: 'Favorite' })).toHaveAttribute('aria-pressed', 'true')
  await dlg.getByRole('button', { name: 'Edit' }).click()
  await expect(dlg.getByRole('heading', { name: 'Edit Recipe' })).toBeVisible()
  await expect(dlg.getByPlaceholder('Enter recipe name')).toHaveValue('Toast Bowl')
  await dlg.getByLabel('Serving Quantity').fill('1')
  await dlg.getByRole('button', { name: 'Save Recipe' }).click()
  await expect(dlg.getByText('Makes 2 servings')).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Explode' }).click()
  await expect(dlg.getByText(/Plate · 3 foods/)).toBeVisible() // recipe + its two ingredients

  await dlg.getByRole('button', { name: /^Toast Bowl/ }).first().click()
  await dlg.getByRole('button', { name: 'Duplicate' }).click()
  await expect(dlg.getByRole('heading', { name: /Toast Bowl \(copy\)/ })).toBeVisible()
  await dlg.getByRole('button', { name: 'Delete' }).click()
  await dlg.locator('input[type=search]').fill('toast bowl')
  await expect(dlg.getByRole('button', { name: /^Toast Bowl/ })).toHaveCount(1) // only the original is left
  await expect(dlg.getByRole('button', { name: /^Toast Bowl \(copy\)/ })).toHaveCount(0)
})

test('dashboard carousel: weekly, energy balance, daily nutrition', async ({ page }) => {
  await seed(page)
  await tab(page, 'Dashboard')
  await page.getByRole('tab', { name: 'Energy Balance' }).click()
  await expect(page.getByText('Difference')).toBeInViewport()
  await page.getByRole('radio', { name: 'Targets' }).click()
  await page.getByRole('tab', { name: 'Daily Nutrition' }).click()
  await expect(page.getByText('Consumed', { exact: true }).first()).toBeInViewport()
  await page.getByRole('radio', { name: 'Remaining' }).last().click()
  await expect(page.getByText(/g left/).first()).toBeVisible()
  await page.getByRole('tab', { name: 'Weekly Nutrition' }).click()
  await expect(page.getByRole('button', { name: 'Previous week' })).toBeInViewport()
})

test('food drawer: back steps through its pages and an accidental close keeps the plate', async ({ page }) => {
  await seed(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await expect(dlg.getByText(/Plate · 1 food/)).toBeVisible()
  await dlg.locator('input[type=search]').fill('hafer')
  await dlg.getByRole('button', { name: /^Haferflocken/ }).first().click()
  await expect(dlg.getByText('Impact on Targets')).toBeVisible()

  await page.goBack() // food page → search, drawer stays open
  await expect(dlg.getByText('Impact on Targets')).toHaveCount(0)
  await expect(dlg.getByText(/Plate · 1 food/)).toBeVisible()
  await page.goBack() // closes the drawer, the plate is kept
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Plate kept · 1 food')).toBeVisible()

  await page.getByLabel('Log food at 19:00').click()
  await expect(dlg.getByText(/Plate · 1 food/)).toBeVisible()
  await dlg.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(page.locator('[data-hour="19"]').getByText('Toast')).toBeVisible()
})

test('deleting an entry can be undone from the toast', async ({ page }) => {
  await seed(page)
  const noon = page.locator('[data-hour="12"]')
  await noon.getByRole('button', { name: 'Edit Toast' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(noon.getByText('Toast')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(noon.getByText('Toast')).toBeVisible()
})

test('English number input: "1,500" kcal in Quick Add means fifteen hundred', async ({ page }) => {
  await seed(page)
  await page.getByLabel('Log food at 20:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('tab', { name: 'Quick Add' }).click()
  await dlg.getByLabel('Calories').fill('1,500')
  await dlg.getByRole('button', { name: 'Log 1500 kcal' }).click()
  await expect(page.locator('[data-hour="20"]').getByText(/1,500/).first()).toBeVisible() // hour total + entry
})
