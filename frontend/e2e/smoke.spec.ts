import type { Locator, Page } from '@playwright/test'
import {
  back,
  centre,
  closeSheet,
  dayPill,
  expect,
  foodMenu,
  localIso,
  longPress,
  MIDWEEK,
  otherDayPill,
  plusButton,
  quickAction,
  readErrorLog,
  readState,
  scanBarcode,
  seed,
  swipe,
  syntheticState,
  tab,
  test,
  touch,
  typeOnPad,
  writeState,
} from './fixtures'

/** Onboarding targets (kcal, protein g, fat g, carbs g) for 30 y / 180 cm / 80 kg / moderately active / lose. */
const METRIC_TARGETS = ['2,330', '176', '65', '260']

/**
 * First day in the nutrition data list (More → Nutrition Data). A row's name is its text: energy first, then macros,
 * date, entries and status ("2,260 kcal · 165P 70F 250C Fri, Sep 18, 2026 · 3 entries Counted"); kJ when set.
 */
const nutritionDay = (page: Page) => page.getByRole('button', { name: /^[\d,.]+ (kcal|kJ) · / }).first()

/**
 * Seed with the clock fixed at noon of {@link MIDWEEK}: every test that uses an hour row ("Log food at 18:00", 23:00)
 * starts from it, so what it sees does not depend on the time of day it runs at ("today", the logger's time chip,
 * the hour rows; the seed shows all hours, so `foldBefore` in `lib/timeline.ts` does not hide them).
 */
async function seedAtNoon(page: Page) {
  await page.clock.setFixedTime(MIDWEEK)
  await seed(page, MIDWEEK)
}

/**
 * Smoke tests in a real browser: every screen must render without a JavaScript error.
 * Uses only synthetic data (no private exports in CI).
 */

test('new user: onboarding and every tab', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'openMacro', exact: true })).toBeVisible()
  await expect(page.getByText('Your data stays on this device.')).toBeVisible()
  await page.getByRole('button', { name: /^Start fresh/ }).click()

  // 1 About you: one field per row, errors at the field, "Next" locked with its reason
  await expect(page.getByRole('img', { name: 'Step 2 of 5' })).toBeVisible()
  const next = page.getByRole('button', { name: 'Next', exact: true })
  const hint = page.getByTestId('onboarding-hint')
  await expect(page.getByLabel('Age', { exact: true })).toHaveAttribute('placeholder', 'e.g. 30')
  await expect(next).toBeDisabled()
  await expect(hint).toHaveText('Enter age, height and weight to start.')
  // A tap on a number field opens the in-app numpad (touch profile), its keys fill the field (00ee195)
  const age = page.getByLabel('Age', { exact: true })
  await expect(age).toHaveAttribute('inputmode', 'none')
  await typeOnPad(age, '30')
  await expect(age).toHaveValue('30')
  await typeOnPad(page.getByLabel('Height (cm)'), '180')
  await typeOnPad(page.getByLabel('Weight (kg)'), '8')
  await expect(hint).toContainText('Check the values')
  await expect(page.getByRole('alert')).toHaveText('Weight between 30–300 kg')
  await typeOnPad(page.getByLabel('Weight (kg)'), '80')
  await expect(page.getByLabel('Weight (kg)')).toHaveValue('80')
  await expect(hint).toHaveCount(0)
  await next.click()
  // 2 Daily life → back keeps the inputs → forward again
  await page.getByRole('radio', { name: /^Moderately active/ }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByLabel('Weight (kg)')).toHaveValue('80')
  await next.click()
  await expect(page.getByRole('radio', { name: /^Moderately active/ })).toHaveAttribute('aria-checked', 'true')
  await next.click()
  // 3 Goal: lose with the default rate and a goal weight
  await page.getByRole('radio', { name: 'Lose' }).click()
  await typeOnPad(page.getByLabel('Goal weight (optional)'), '75')
  await next.click()
  // 4 Your start: expenditure and the four daily targets — the same the plan shows afterwards
  const startCard = page.getByTestId('onboarding-start')
  // 30 y, 180 cm, 80 kg, male, moderately active, lose at the default rate (values read from the app, not computed)
  await expect(startCard).toContainText('2,759 kcal') // estimated expenditure
  const values = await startCard.locator('dd').allInnerTexts()
  expect(values).toEqual(METRIC_TARGETS) // kcal, protein, fat, carbs
  await expect(page.getByText(/Mifflin/)).toHaveCount(0)
  await page.getByRole('button', { name: /Let's go/ }).click()
  // The food log, at the top, with the empty state
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible()
  await expect(page.getByText('Nothing logged yet today')).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await tab(page, 'Plan')
  await expect(page.getByTestId('daily-targets').locator('dd')).toHaveText(values)
  // A loss rate carries a typographic minus, like every other signed number
  await expect(page.getByText(/^−[\d.]+ %$/).first()).toBeVisible()
  // Empty overview tiles name the next step instead of "–" or "0"
  await tab(page, 'Overview')
  await expect(page.getByRole('button', { name: /^Protein/ })).toContainText('Log food to see this')
  await expect(page.getByRole('button', { name: /^Steps/ })).toContainText('Log steps to see this')
  await tab(page, 'Journal')
  // Changes within 300 ms of the last write are saved together a moment later (store/storage.ts);
  // a reload faster than any person cuts that write off.
  await page.waitForTimeout(400)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible()

  await expect(page.locator('nav')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible()
  for (const t of ['Overview', 'Plan', 'More', 'Journal']) {
    await tab(page, t)
    await expect(page.locator('main')).toBeVisible()
  }
  // + → logger (no menu in between) → Quick Add log
  await plusButton(page).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Quick entry' }).click()
  await typeOnPad(page.getByRole('dialog').getByLabel('Protein (g)'), '30')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Log · \d\d:00$/ })
    .click()
  await expect(page.getByText('Quick Add').first()).toBeVisible()
})

test('+ opens the logger on today from any tab; long press offers scan, quick entry, weight', async ({ page }) => {
  await seed(page)
  await otherDayPill(page).click() // another day in the food log
  await tab(page, 'Overview')
  await plusButton(page).click()
  const dlg = page.getByRole('dialog')
  await expect(dlg.locator('input[type=search]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeAttached() // back on the food log, today
  await closeSheet(page)
  // No icon bar above the dock in the food log any more
  await expect(page.getByRole('button', { name: 'Recipes', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Barcode', exact: true })).toHaveCount(0)

  await longPress(plusButton(page))
  const menu = page.getByRole('dialog', { name: 'Quick actions' })
  for (const name of ['Scan barcode', 'Quick entry', 'Weight']) await expect(menu.getByRole('button', { name, exact: true })).toBeVisible()
  await expect(menu.getByRole('button')).toHaveCount(4) // the three plus Close
  await expect(page.getByRole('dialog')).toHaveCount(1) // the click after the release did not open the logger too
  await menu.getByRole('button', { name: 'Quick entry' }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Quick entry' })).toBeVisible()
  await closeSheet(page)
  await quickAction(page, 'Weight')
  await expect(page.getByRole('dialog', { name: 'Weight' })).toBeVisible()
})

test('existing history: dashboard, details, data managers, nutrients, strategy', async ({ page }) => {
  await seedAtNoon(page)

  await tab(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
  // Weekly report for last week until dismissed
  const report = page.getByRole('region', { name: 'Weekly report' })
  await expect(report.getByText('Days logged')).toBeVisible()
  await report.getByRole('button', { name: 'Done' }).click()
  await expect(report).toHaveCount(0)
  // Week list: the week buttons are screen-reader / keyboard controls (visible on focus)
  const days = page.getByRole('list', { name: 'Days of the week' })
  await expect(days.getByRole('button', { name: /^Today, / })).toHaveAttribute('aria-current', 'date')
  await expect(page.getByRole('button', { name: 'Next week' })).toBeDisabled()
  await page.getByRole('button', { name: 'Previous week' }).focus()
  await page.keyboard.press('Enter')
  await expect(days.getByRole('button', { name: /^Today, / })).toHaveCount(0)
  await page.locator('section').getByRole('button', { name: 'Today', exact: true }).click() // back to today for the food log below
  await expect(days.getByRole('button', { name: /^Today, / })).toHaveAttribute('aria-expanded', 'true')
  // One line per day: eaten / target
  await expect(days.getByRole('button', { name: /^Today, / })).toContainText('/')

  // Expenditure detail with every range / granularity / axis mode
  await page
    .getByRole('button', { name: /^Expenditure/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  for (const r of ['1W', '3M', 'All']) await page.getByRole('radio', { name: r }).click()
  for (const g of ['W', 'M', 'D']) await page.getByLabel('Group by').selectOption(g)
  await page.getByRole('button', { name: 'Expand axis' }).click()
  await page.getByRole('button', { name: /^Nutrition Data/ }).click()
  await expect(page.getByRole('heading', { name: 'Nutrition Data', exact: true })).toBeVisible()
  await nutritionDay(page).click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Incomplete' }).click()
  await closeSheet(page)
  await back(page)
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  await back(page)

  await page
    .getByRole('button', { name: /^Trend weight/ })
    .first()
    .click()
  await page.getByLabel('Group by').selectOption('W')
  await page
    .getByRole('button', { name: /^Scale Weight/ })
    .first()
    .click()
  await page.getByRole('button', { name: 'Add weigh-in' }).click()
  await typeOnPad(page.getByRole('dialog').getByLabel('Weight (kg)'), '85.5')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await back(page)
  await back(page)

  await page.getByRole('button', { name: 'See all' }).first().click()
  await expect(page.getByRole('heading', { name: 'Nutrients', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Sodium/ }).click()
  await closeSheet(page)
  await back(page)
  await page.getByRole('button', { name: /^Body Fat/ }).click()
  await expect(page.getByRole('heading', { name: 'Body', exact: true })).toBeVisible()
  await back(page)

  // Food log: entry with a unit, switch unit
  await tab(page, 'Journal')
  await page.getByRole('button', { name: 'Edit Toast' }).click()
  // The unit is a button in the amount field that opens a list of units
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Unit Toast$/ })
    .click()
  await page.getByRole('radio', { name: /^g$/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(/Toast/).first()).toBeVisible()

  // Plate: search catalog, log
  await page.getByLabel('Log food at 18:00').click()
  await page.getByRole('dialog').locator('input[type=search]').fill('milch')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Milch/ })
    .first()
    .click()
  await page.getByRole('dialog').getByLabel('Amount', { exact: true }).blur() // the numpad opens with the page; close it
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Log · \d\d:00$/ })
    .click()

  // Strategy: check-in and goal
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Start check-in' }).click()
  await expect(page.getByTestId('checkin-why')).toHaveText(/^Calorie target/)
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toBeVisible()
  await page.getByRole('button', { name: 'Change goal' }).click()
  await closeSheet(page)

  // More: every settings page
  await tab(page, 'More')
  for (const p of ['Import Data', 'Backup', 'Health Connect', 'Reminders', 'Storage & Sync', 'Algorithm', 'Device & Data']) {
    await page.getByRole('button', { name: new RegExp(`^${p}`) }).click()
    await expect(page.locator('header h1')).toHaveText(p)
    await back(page)
  }
})

test('browser back button closes sheets and pages before leaving', async ({ page }) => {
  await seed(page)
  await tab(page, 'Overview')
  await page
    .getByRole('button', { name: /^Expenditure/ })
    .first()
    .click()
  await page.getByRole('button', { name: /^Nutrition Data/ }).click()
  await nutritionDay(page).click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Nutrition Data', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
})

test('food detail page: units, impact, add to plate and log', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click() // row → detail page
  await expect(dlg.getByText('Today after logging', { exact: true })).toBeVisible()
  await expect(dlg.getByRole('heading', { name: 'Carb Breakdown', exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: /Unit Toast$/ }).click()
  await dlg.getByRole('radio', { name: /^g$/ }).click()
  await expect(dlg.getByRole('radio', { name: /^g$/ })).toHaveCount(0) // the unit list closes
  await expect(dlg.getByLabel('Amount')).toHaveValue('75') // 2 servings of 37.5 g → 75 g
  await dlg.getByLabel('Amount').fill('100')
  await expect(dlg.getByText('260', { exact: true })).toBeVisible() // kcal for 100 g
  await dlg.getByLabel('Amount').blur()
  await dlg.getByRole('button', { name: 'Add to Plate' }).click()
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()

  await dlg
    .getByRole('button', { name: /^Haferflocken/ })
    .first()
    .click()
  // With something on the plate the food page only adds to it; the plate footer below logs everything
  await expect(dlg.getByRole('button', { name: /^Log · / })).toHaveCount(0)
  await dlg.getByLabel('Amount').blur()
  await dlg.getByRole('button', { name: 'Add to plate (2)' }).click()
  await dlg.getByRole('button', { name: 'Log 2 · 18:00' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const evening = page.locator('[data-hour="18"]')
  await expect(evening.getByText('Toast')).toBeVisible()
  await expect(evening.getByText('Haferflocken')).toBeVisible()
})

test('drag & drop moves an entry to another hour (mouse)', async ({ page }) => {
  await seed(page)
  const card = page.locator('[data-hour="12"]').getByRole('button', { name: /^Edit Toast/ })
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
  const t = await touch(page)
  const card = page.locator('[data-hour="8"]').getByRole('button', { name: /^Edit Haferflocken/ })
  // Start with 08:00 just under the header, so the drop target is well above the dock
  await page.evaluate(() => {
    const el = document.querySelector('[data-hour="8"]')!
    window.scrollBy(0, el.getBoundingClientRect().top - 180)
  })
  const box = (await card.boundingBox())!
  const x = box.x + 60
  await t('touchStart', x, box.y + box.height / 2)
  await page.waitForTimeout(500)
  const target = (await page.locator('[data-hour="10"]').boundingBox())!
  for (let y = box.y + box.height / 2; y <= target.y + 15; y += 12) await t('touchMove', x, y)
  await t('touchMove', x, target.y + 15)
  await t('touchEnd', x, target.y + 15)
  await expect(page.locator('[data-hour="10"]').getByText('Haferflocken')).toBeVisible()
})

test('recipe builder, recipe actions (favorite, explode, edit, delete)', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'New recipe' }).click()
  await expect(dlg.getByRole('heading', { name: 'Create Recipe' })).toBeVisible()
  await dlg.getByPlaceholder('Enter recipe name').fill('Toast Bowl')
  await dlg.getByLabel('Serving Quantity').fill('2')
  // Several ingredients at once: "+" turns into "✓", then take them over
  await dlg.getByRole('button', { name: 'Add ingredients' }).click()
  for (const q of ['toast', 'haferflocken']) {
    await dlg.locator('input[type=search]').fill(q)
    await dlg
      .getByRole('button', { name: new RegExp(`^${q}`, 'i') })
      .first()
      .click()
  }
  await expect(dlg.getByRole('button', { pressed: true })).toHaveCount(1) // only the visible one; the other is picked too
  await dlg.getByRole('button', { name: 'Use 2 ingredients' }).click()
  await expect(dlg.getByText('Weight of ingredients is 155 g')).toBeVisible() // 2 × 37.5 g toast + 80 g oats
  await dlg.getByRole('button', { name: 'Weight after cooking and steps' }).click()
  await expect(dlg.getByText('Per serving weight will be 77.5 g (sum of ingredients)')).toBeVisible()
  await dlg.getByRole('radio', { name: 'Recipe' }).click()
  await expect(dlg.getByText(/kcal per recipe/)).toBeVisible()
  await dlg.getByRole('button', { name: 'Create Recipe' }).click()
  // The new recipe opens on its own page, ready to log
  await expect(dlg.getByRole('heading', { name: /^Toast Bowl/ })).toBeVisible()
  await expect(dlg.getByText('Ingredients', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Favorite' }).click()
  await expect(dlg.getByRole('button', { name: 'Favorite' })).toHaveAttribute('aria-pressed', 'true')
  await foodMenu(page, 'Edit')
  await expect(dlg.getByRole('heading', { name: 'Edit Recipe' })).toBeVisible()
  await expect(dlg.getByPlaceholder('Enter recipe name')).toHaveValue('Toast Bowl')
  await dlg.getByLabel('Serving Quantity').fill('1')
  await dlg.getByRole('button', { name: 'Weight after cooking and steps' }).click()
  await dlg.getByLabel('Preparation steps').fill('Toast the bread\nTop with oats')
  await dlg.getByRole('button', { name: 'Save Recipe' }).click()
  await expect(dlg.getByText('Makes 2 servings')).toHaveCount(0)
  await expect(dlg.getByRole('button', { name: 'Favorite' })).toHaveAttribute('aria-pressed', 'true') // edit keeps the favorite
  // Scale the batch and cook step by step
  await dlg.getByRole('radio', { name: '×2' }).click()
  await expect(dlg.getByText('4 portion · 150 g')).toBeVisible()
  await expect(dlg.getByText('160 g', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Prepare ×2' }).click()
  const prep = page.getByRole('dialog', { name: 'Prepare Toast Bowl' })
  await expect(prep.getByText(/Haferflocken – 160 g/)).toBeVisible()
  await prep.getByRole('button', { name: 'Next' }).click()
  await expect(prep.getByText('Toast the bread')).toBeVisible()
  await prep.getByRole('button', { name: 'Next' }).click()
  await prep.getByRole('button', { name: 'Done' }).click()
  await expect(prep).toHaveCount(0)
  await dlg.getByRole('radio', { name: '×1' }).click()
  await foodMenu(page, 'Explode')
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible() // its two ingredients

  await dlg
    .getByRole('button', { name: /^Toast Bowl/ })
    .first()
    .click()
  await foodMenu(page, 'Duplicate')
  await expect(dlg.getByRole('heading', { name: /Toast Bowl \(copy\)/ })).toBeVisible()
  // Deleting asks nothing (no native confirm()): it can be undone from the toast
  await foodMenu(page, 'Delete from catalog')
  const deleted = page.getByRole('status').filter({ hasText: 'Toast Bowl (copy) deleted' })
  await expect(deleted.getByRole('button', { name: 'Undo' })).toBeVisible()
  await dlg.locator('input[type=search]').fill('toast bowl')
  // Rows (not their "+"/"✓" buttons): only the original is left
  await expect(dlg.getByRole('button', { name: /^Toast Bowl.*kcal/ })).toHaveCount(1)
  await expect(dlg.getByRole('button', { name: /^Toast Bowl \(copy\)/ })).toHaveCount(0)
})

test('overview sections: week, day in detail, energy balance', async ({ page }) => {
  // A Wednesday: the page length depends on how many days of the week have passed (measured mid-week)
  const wed = new Date('2026-11-11T12:00:00')
  await page.clock.setFixedTime(wed)
  await seed(page, wed)
  await tab(page, 'Overview')
  // The day card is on top, the page is short, the week has one line per day
  const first = await page
    .locator('main')
    .filter({ has: page.getByTestId('today-card') })
    .locator('[data-testid]')
    .first()
    .getAttribute('data-testid')
  expect(first).toBe('today-card')
  // Page length (measured without last week's report, which shows until it is ticked off)
  await page.getByRole('region', { name: 'Weekly report' }).getByRole('button', { name: 'Done' }).click()
  // (+ the "Customize overview" link at the bottom; the Micronutrients tile and the "Last month" card raised this)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(3100)
  const rows = page.getByRole('list', { name: 'Days of the week' }).getByRole('listitem')
  expect(await rows.count()).toBeLessThanOrEqual(7)
  await expect(page.getByRole('button', { name: 'Settings' })).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Days of the week' })).toBeVisible()
  // The 30-day energy balance is folded under the tiles
  await page.getByRole('button', { name: 'Energy balance – last 30 days' }).click()
  await expect(page.getByText('Balance Ø')).toBeVisible()
  await expect(page.getByText('Expenditure Ø')).toBeVisible()
  await page.getByRole('radio', { name: 'Targets' }).click()
  await expect(page.getByText('Target Ø')).toBeVisible()
  // The day card at the top: eaten by default, switchable to what is left
  const day = page.getByTestId('today-card')
  await day.scrollIntoViewIfNeeded()
  await expect(day.getByText(/^Consumed/)).toBeVisible()
  await expect(day.getByText(/g (left|over)/).first()).toBeVisible()
  await day.getByRole('radio', { name: 'Left', exact: true }).click()
  await expect(day.getByRole('radio', { name: 'Left', exact: true })).toHaveAttribute('aria-checked', 'true')
  await day.click({ position: { x: 20, y: 120 } }) // a tap on the card switches back
  await expect(day.getByRole('radio', { name: 'Consumed', exact: true })).toHaveAttribute('aria-checked', 'true')
})

test('week list: swipe pages through weeks, never past the current one; rows open and close', async ({ page }) => {
  await seed(page)
  await tab(page, 'Overview')
  const days = page.getByRole('list', { name: 'Days of the week' })
  const todayRow = days.getByRole('button', { name: /^Today, / })
  await expect(todayRow).toHaveAttribute('aria-expanded', 'true')
  await todayRow.click()
  await expect(todayRow).toHaveAttribute('aria-expanded', 'false')
  await todayRow.click()
  await expect(todayRow).toHaveAttribute('aria-expanded', 'true')
  const swipeWeek = async (dx: number) => {
    const box = (await days.boundingBox())!
    await swipe(page, { x: dx < 0 ? 330 : 40, y: box.y + 40 }, dx)
  }
  await days.scrollIntoViewIfNeeded()
  await swipeWeek(200) // → previous week
  await expect(todayRow).toHaveCount(0)
  await expect(page.locator('section').getByRole('button', { name: 'Today', exact: true })).toBeVisible()
  await swipeWeek(-200) // → back to this week
  await expect(todayRow).toHaveCount(1)
  await swipeWeek(-200) // nothing after the current week
  await expect(todayRow).toHaveCount(1)
})

test('offline: search stays local, no error', async ({ page, context }) => {
  await seedAtNoon(page)
  await context.setOffline(true)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('reis')
  await dlg.locator('input[type=search]').press('Enter') // Enter would search online when connected
  const offline = dlg.getByRole('button', { name: 'Offline – your catalog only' })
  await expect(offline).toBeVisible()
  await expect(offline).toBeDisabled()
  await expect(dlg.getByText('The online search did not answer. Try again.')).toHaveCount(0)
  await context.setOffline(false)
  await expect(dlg.getByRole('button', { name: 'Search “reis” online' })).toBeEnabled()
})

test('food drawer: back steps through its pages and an accidental close keeps the plate', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()
  await dlg.locator('input[type=search]').fill('hafer')
  await dlg
    .getByRole('button', { name: /^Haferflocken/ })
    .first()
    .click()
  await expect(dlg.getByText('Today after logging (with plate)', { exact: true })).toBeVisible()
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible() // the plate footer stays on the food page

  await page.goBack() // food page → search, drawer stays open
  await expect(dlg.getByText('Today after logging (with plate)', { exact: true })).toHaveCount(0)
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()
  // The plate page is a layer of its own
  await dlg.getByRole('button', { name: /^Plate · 1/ }).click()
  await expect(dlg.getByRole('heading', { name: 'Plate · 1 food' })).toBeVisible()
  await page.goBack()
  await expect(dlg.getByRole('heading', { name: 'Plate · 1 food' })).toHaveCount(0)
  await page.goBack() // closes the drawer, the plate is kept: "+" shows its count
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(plusButton(page)).toHaveAccessibleName('Log food, plate: 1')

  await page.getByLabel('Log food at 19:00').click()
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Log 1 · 19:00' }).click()
  await expect(page.locator('[data-hour="19"]').getByText('Toast')).toBeVisible()
})

test('deleting an entry can be undone from the toast', async ({ page }) => {
  await seed(page)
  const noon = page.locator('[data-hour="12"]')
  await noon.getByRole('button', { name: 'Edit Toast' }).click()
  await foodMenu(page, 'Delete')
  await expect(noon.getByText('Toast')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(noon.getByText('Toast')).toBeVisible()
})

test('logging can be undone from the toast at the bottom', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 20:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'Quick entry' }).click()
  await typeOnPad(dlg.getByLabel('Calories'), '432')
  await dlg.getByRole('button', { name: 'Log · 20:00' }).click()
  const evening = page.locator('[data-hour="20"]')
  await expect(evening.getByText('Quick Add')).toBeVisible()
  const toast = page.getByRole('status').filter({ hasText: '432 kcal at 20:00' })
  await expect(toast).toBeVisible()
  // Above the dock, not over it
  const [t, nav] = await Promise.all([toast.boundingBox(), page.locator('nav').boundingBox()])
  expect(t!.y + t!.height).toBeLessThanOrEqual(nav!.y)
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(evening.getByText('Quick Add')).toHaveCount(0)
})

test('check-in can be undone from the toast', async ({ page }) => {
  await seed(page)
  await tab(page, 'Plan')
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Start check-in' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toHaveCount(0)

  // One way into the check-in, one way to the goal; after the check-in there is no early one until the next is due
  await expect(page.getByRole('button', { name: /check-in|check in/i })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Change goal' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Start check-in' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('button', { name: /check-in|check in/i })).toHaveCount(0)
  await expect(page.getByText(/^Check-in in \d+ days?$/)).toBeVisible()
  // Same targets every day: one line, not seven columns
  await expect(page.getByTestId('daily-targets').getByTestId('program-bars')).toHaveCount(0)
})

test('quick entry joins the plate and is logged with it; a plate line can be changed on its own page', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 20:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await dlg.getByRole('button', { name: 'Quick entry' }).click()
  await typeOnPad(dlg.getByLabel('Calories'), '300')
  await dlg.getByRole('button', { name: 'Add to plate (2)' }).click()
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible()
  // Plate page: change the toast amount there, remove nothing
  await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
  await dlg.getByRole('button', { name: /^Toast/ }).click()
  await dlg.getByRole('group', { name: 'Common sizes' }).getByRole('button', { name: '1', exact: true }).click()
  await dlg.getByRole('button', { name: 'Apply' }).click()
  await expect(dlg.getByRole('button', { name: /^Toast 1 serving/ })).toBeVisible()
  // Remove with undo (trash ≥ 44 px)
  const trash = dlg.getByRole('button', { name: 'Remove Toast' })
  const box = await trash.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await trash.click()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await dlg.getByRole('button', { name: 'Log 2 · 20:00' }).click()
  const evening = page.locator('[data-hour="20"]')
  await expect(evening.getByText('Toast')).toBeVisible()
  await expect(evening.getByText('Quick Add')).toBeVisible()
})

test('barcode: a hit opens the product page (plate stays empty); unknown and offline offer two ways on', async ({ page, context }) => {
  await seedAtNoon(page)
  await page.route('**/api/v2/product/**', (route) => {
    const known = route.request().url().includes('4000000000001')
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        known
          ? {
              status: 1,
              product: {
                code: '4000000000001',
                product_name: 'Scan Yoghurt',
                nutriments: { 'energy-kcal_100g': 60, proteins_100g: 4, carbohydrates_100g: 5, fat_100g: 2 },
              },
            }
          : { status: 0 },
      ),
    })
  })
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Scan barcode' }).click()
  await scanBarcode(dlg, '4000000000001')
  await expect(dlg.getByRole('heading', { name: /Scan Yoghurt/ })).toBeVisible()
  await expect(dlg.getByText(/^Plate ·/)).toHaveCount(0)
  // The product page opens with the numpad on the amount; "Done" closes it, "Add to plate" returns to the scanner
  await page.getByTestId('numpad').getByRole('button', { name: 'Done', exact: true }).click()
  await dlg.getByRole('button', { name: 'Add to Plate' }).click()
  await expect(dlg.getByLabel('Barcode', { exact: true })).toBeVisible()
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()

  await scanBarcode(dlg, '4000000000002')
  await expect(dlg.getByText('No product found for 4000000000002.')).toBeVisible()
  await expect(dlg.getByRole('status').getByRole('button')).toHaveText(['Scan again', 'Create as a food'])
  // With a plate, its "Log" is the one primary (accent) button on the page
  await expect(dlg.locator('.btn-primary')).toHaveText(['Log 1 · 18:00'])
  await dlg.getByRole('button', { name: 'Scan again' }).click()

  // Offline: no request goes to Open Food Facts, the page says why
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/v2/product/')) sent.push(r.url())
  })
  await context.setOffline(true)
  await scanBarcode(dlg, '4000000000003')
  await expect(dlg.getByText('Offline. Your catalog does not know this barcode.')).toBeVisible()
  expect(sent).toEqual([])
  await dlg.getByRole('button', { name: 'Create as a food' }).click()
  await expect(dlg.getByPlaceholder('Barcode (optional)')).toHaveValue('4000000000003')
  await context.setOffline(false)
})

test('quick entry: calories come first', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 20:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'Quick entry' }).click()
  const fields = dlg.locator('input')
  await expect(fields.first()).toHaveAccessibleName('Calories')
  await expect(dlg.getByText('Name (optional)')).toBeVisible()
})

test('English number input: "1,500" kcal in Quick Add means fifteen hundred', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 20:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'Quick entry' }).click()
  await dlg.getByLabel('Calories').fill('1,500')
  await dlg.getByRole('button', { name: 'Log · 20:00' }).click()
  await expect(page.locator('[data-hour="20"]').getByText(/1,500/).first()).toBeVisible() // hour total + entry
})

test('uncaught errors land in the local error log (More → Device & Data)', async ({ page }) => {
  await seed(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Device & Data/ }).click()
  await expect(page.getByText('No errors recorded.')).toBeVisible()
  // Same event the browser fires for an uncaught error (dispatched, so the test itself stays error-free).
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'e2e probe', error: new Error('e2e probe') })))
  await expect(page.getByText('Error: e2e probe')).toBeVisible()
  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(page.getByText('No errors recorded.')).toBeVisible()
})

test('saved meals: save the plate or an hour, then log the meal with one tap', async ({ page }) => {
  await seedAtNoon(page)
  // 1) Plate → "Save as meal"
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await dlg.locator('input[type=search]').fill('milch')
  await dlg.getByRole('button', { name: /Milch.*to plate/ }).click()
  await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
  await dlg.getByRole('button', { name: 'Save as meal' }).click()
  await expect(dlg.getByLabel('Meal name')).toHaveValue('Dinner') // suggested from the hour
  await dlg.getByLabel('Meal name').fill('Toast & milk')
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Meal “Toast & milk” saved')).toBeVisible()
  // Clearing the plate can be undone
  await dlg.getByRole('button', { name: 'Clear plate' }).click()
  await expect(dlg.getByText(/^Plate · /)).toHaveCount(0)
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
  await dlg.getByRole('button', { name: 'Clear plate' }).click()
  await closeSheet(page)

  // 2) Hour menu → "Save as meal" (08:00 has oats + milk in the seed)
  await page.getByRole('button', { name: 'Hour menu 08:00' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Save as meal/ })
    .click()
  await expect(page.getByRole('dialog').getByLabel('Meal name')).toHaveValue('Breakfast')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Meal “Breakfast” saved')).toBeVisible()

  // 3) Search shows meals; open one, log it
  await page.getByLabel('Log food at 19:00').click()
  await expect(dlg.getByRole('heading', { name: 'Meals' })).toBeVisible()
  await dlg.locator('input[type=search]').fill('toast &')
  await dlg.getByRole('button', { name: /^Toast & milk/ }).click()
  await expect(dlg.getByText('2 foods', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Log', exact: true }).click()
  const evening = page.locator('[data-hour="19"]')
  await expect(evening.getByText('Toast')).toBeVisible()
  await expect(evening.getByText('Milch 1,5 %')).toBeVisible()

  // 4) "+" on a meal puts its foods on the plate
  await page.getByLabel('Log food at 20:00').click()
  await dlg.getByRole('button', { name: 'Add meal Breakfast to plate' }).click()
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible()
})

test('logger: chips filter the list, "+" turns into "✓" and back, the time chip changes day and hour', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  // One header line: close, title, time chip
  const chip = dlg.getByRole('button', { name: /^When:/ })
  await expect(chip).toHaveText(/Today · 18:00/)
  const [head, title] = await Promise.all([chip.boundingBox(), dlg.getByText('Log food', { exact: true }).boundingBox()])
  expect(Math.abs(head!.y + head!.height / 2 - (title!.y + title!.height / 2))).toBeLessThan(6)
  expect(title!.height).toBeLessThan(32) // no line break
  await expect(dlg.getByRole('button', { name: 'Scan barcode' })).toBeVisible()

  // Filter chips: recipes only shows recipes (none in the seed)
  await dlg.getByRole('radio', { name: 'Recipes' }).click()
  await expect(dlg.getByRole('radio', { name: 'Recipes' })).toHaveAttribute('aria-checked', 'true')
  await expect(dlg.getByText('A recipe is one dish made of ingredients, logged per serving.')).toBeVisible()
  await expect(dlg.getByRole('button', { name: /^Toast/ })).toHaveCount(0)
  await dlg.getByRole('radio', { name: 'All' }).click()

  // "+" → "✓" (pressed); tapping "✓" takes it off the plate again
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  const picked = dlg.getByRole('button', { name: 'Toast is on the plate – tap to remove' })
  await expect(picked).toHaveAttribute('aria-pressed', 'true')
  await expect(dlg.locator('input[type=search]')).toHaveValue('toast')
  await picked.click()
  await expect(dlg.getByRole('button', { name: 'Add Toast to plate' })).toBeVisible()
  await expect(dlg.getByText(/Plate ·/)).toHaveCount(0)

  // Nothing in the catalog: create it with the search text as its name
  await dlg.locator('input[type=search]').fill('xyzfood')
  await dlg.getByRole('button', { name: 'Create “xyzfood” as a food' }).click()
  await expect(dlg.getByRole('textbox', { name: /^Name/ })).toHaveValue('xyzfood')
  await closeSheet(page)

  // Time chip: yesterday, 08:00 → the entry lands there
  await page.getByLabel('Log food at 18:00').click()
  await chip.click()
  const when = page.getByRole('dialog', { name: 'When?' })
  await when.getByRole('radio', { name: 'Yesterday' }).click()
  await when.getByRole('radio', { name: '08:00' }).click()
  await expect(when).toHaveCount(0)
  await expect(chip).toHaveText(/Yesterday · 08:00/)
  await dlg.locator('input[type=search]').fill('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await dlg.getByRole('button', { name: 'Log 1 · 08:00' }).click()
  await expect(page.getByRole('heading', { name: 'Yesterday', exact: true })).toBeVisible()
  await expect(page.locator('[data-hour="8"]').getByText('Toast')).toBeVisible()
})

test('after logging the hour is in view and the new entry is highlighted', async ({ page }) => {
  await seedAtNoon(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await plusButton(page).click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: /^When:/ }).click()
  await page.getByRole('dialog', { name: 'When?' }).getByRole('radio', { name: '23:00' }).click()
  await dlg.locator('input[type=search]').fill('toast')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click()
  await dlg.getByRole('button', { name: 'Log · 23:00' }).click()
  const entry = page.locator('[data-hour="23"] [data-entry]').filter({ hasText: 'Toast' })
  await expect(entry).toBeInViewport()
  await expect(entry.getByTestId('entry-fresh')).toHaveCount(1)
  await expect(entry.getByTestId('entry-fresh')).toHaveCount(0, { timeout: 4000 }) // only briefly
})

test('plate can be saved as a recipe', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  for (const q of ['toast', 'haferflocken']) {
    await dlg.locator('input[type=search]').fill(q)
    await dlg
      .getByRole('button', { name: new RegExp(`^Add ${q} to plate`, 'i') })
      .first()
      .click()
  }
  await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
  await dlg.getByRole('button', { name: 'Save as recipe' }).click()
  await expect(dlg.getByRole('heading', { name: 'Create Recipe' })).toBeVisible()
  await expect(dlg.getByText('Toast', { exact: true })).toBeVisible()
  await expect(dlg.getByText('Haferflocken', { exact: true })).toBeVisible()
})

test('editor asks before discarding a draft; every field has a visible label', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'New food' }).click()
  for (const name of ['Name', 'kcal', 'Protein', 'Fat', 'Carbs']) await expect(dlg.getByText(name, { exact: true }).first()).toBeVisible()
  await dlg.getByRole('textbox', { name: /^Name/ }).fill('Draft food')
  await dlg.getByRole('button', { name: 'Back', exact: true }).click()
  const ask = page.getByRole('dialog', { name: 'Discard draft?' })
  await ask.getByRole('button', { name: 'Keep editing' }).click()
  await expect(dlg.getByRole('textbox', { name: /^Name/ })).toHaveValue('Draft food')
  await dlg.getByRole('button', { name: 'Back', exact: true }).click()
  await ask.getByRole('button', { name: 'Discard' }).click()
  await expect(dlg.locator('input[type=search]')).toBeVisible()
})

test('suggestions for the hour and "same as yesterday"', async ({ page }) => {
  await seedAtNoon(page) // oats + milk at 08:00 and toast at 12:00 on the last three days
  await page.getByLabel('Log food at 08:00').click()
  const dlg = page.getByRole('dialog')
  await expect(dlg.getByRole('heading', { name: 'Usually at 08:00' })).toBeVisible()
  await dlg.getByRole('button', { name: 'Add Haferflocken to plate' }).first().click()
  await dlg.getByRole('button', { name: /^Plate · 1/ }).click()
  await expect(dlg.getByRole('button', { name: /^Haferflocken 80 g/ })).toBeVisible() // the usual amount at this time
  await dlg.getByRole('button', { name: 'Back', exact: true }).click()

  await dlg.getByRole('button', { name: /^Same as yesterday at 08:00/ }).click()
  const morning = page.locator('[data-hour="8"]')
  await expect(morning.getByText('Haferflocken')).toHaveCount(2) // today's + yesterday's copy
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(morning.getByText('Haferflocken')).toHaveCount(1)
})

test('food log: small header with one energy line, day values, hour row without a time button', async ({ page }) => {
  // Mid-week: yesterday is in the week strip (on a Monday the strip starts with today)
  await page.clock.setFixedTime(MIDWEEK)
  await seed(page, MIDWEEK)
  const header = await page.locator('header').boundingBox()
  expect(header!.height).toBeLessThanOrEqual(160)
  // Eaten | Left is shared with the overview
  await page.locator('header').getByRole('radio', { name: 'Left' }).click()
  await expect(page.getByTestId('day-kcal')).toContainText(/left|over target/)
  await tab(page, 'Overview')
  await expect(page.getByTestId('today-card').getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('today-card').getByRole('radio', { name: 'Consumed' }).click()
  await tab(page, 'Journal')
  await expect(page.locator('header').getByRole('radio', { name: 'Eaten' })).toHaveAttribute('aria-checked', 'true')
  // The time is text; one entry → no hour total, two → total
  const noon = page.locator('[data-hour="12"]')
  await expect(noon.getByRole('button', { name: '12:00', exact: true })).toHaveCount(0)
  await expect(noon.getByText(/^195 kcal$/)).toHaveCount(1) // only the entry's own kcal
  await expect(page.locator('[data-hour="8"]').getByText(/^419 kcal · /)).toBeVisible() // the hour total carries the macros too
  // Weight chip opens the weight sheet for the shown day
  await dayPill(page, localIso(-1, MIDWEEK)).click()
  await page
    .getByTestId('day-values')
    .getByRole('button', { name: /^(Weight today|Add weight)/ })
    .click()
  await expect(page.getByRole('dialog', { name: 'Weight' }).getByRole('button', { name: /^Date:/ })).not.toContainText('Today')
})

test('multi-select: copy several entries to another hour, delete with undo, back leaves the mode', async ({ page }) => {
  await seed(page)
  const bar = page.getByRole('toolbar', { name: 'Selected entries' })
  // Multi-select starts from the day menu; the letter on an entry is decoration
  const selectEntries = async () => {
    await page.getByLabel('Edit day').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Select entries/ })
      .click()
  }
  await selectEntries()
  await page.getByRole('button', { name: 'Select Toast' }).click()
  await page.locator('[data-hour="8"] li').filter({ hasText: 'Haferflocken' }).click() // tap toggles while selecting
  await expect(bar.getByText('2 entries selected')).toBeVisible()
  await bar.getByRole('button', { name: 'Copy' }).click()
  // "Where to?": today, one hour for both (instead of keeping their times)
  const where = page.getByRole('dialog', { name: 'Where to?' })
  await where.getByRole('radio', { name: 'Today' }).click()
  await where.getByRole('switch', { name: 'Keep the times' }).click()
  await where.getByRole('radio', { name: '18:00' }).click()
  await where.getByRole('button', { name: 'Copy here' }).click()
  const evening = page.locator('[data-hour="18"]')
  await expect(evening.getByText('Toast')).toBeVisible()
  await expect(evening.getByText('Haferflocken')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Paste' })).toHaveCount(0) // nothing waits to be pasted

  await selectEntries()
  await evening.getByRole('button', { name: 'Select Toast' }).click()
  await evening.getByRole('button', { name: 'Select Haferflocken' }).click()
  await bar.getByRole('button', { name: 'Delete selected' }).click()
  await expect(evening.locator('[data-entry]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(evening.locator('[data-entry]')).toHaveCount(2)

  await selectEntries()
  await page.getByRole('button', { name: 'Select Milch 1,5 %' }).click()
  await expect(bar).toBeVisible()
  await page.goBack()
  await expect(bar).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit Toast' }).first()).toBeVisible()
})

test('copy a day to several days (single dates and a range) in one step, with undo', async ({ page }) => {
  await seedAtNoon(page) // Wednesday, 11 Nov 2026
  await page.getByLabel('Edit day').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Copy day to/ })
    .click()
  const where = page.getByRole('dialog', { name: 'Where to?' })
  await where.getByRole('radio', { name: 'Several days' }).click()
  // The source day cannot be chosen; Friday as a single date, then Mon 16 – Wed 18 as a range
  await expect(where.getByRole('button', { name: /Nov 11, 2026/ })).toBeDisabled()
  await where.getByRole('button', { name: /Nov 13, 2026/ }).click()
  await where.getByRole('radio', { name: 'Ranges' }).click()
  await where.getByRole('button', { name: /Nov 18, 2026/ }).click()
  await where.getByRole('button', { name: /Nov 16, 2026/ }).click()
  await expect(where.getByText('4 days selected')).toBeVisible()
  await where.getByRole('button', { name: 'Copy to 4 days' }).click()
  await expect(page.getByText('Copied to 4 days')).toBeVisible()
  // The journal stays on the source day; the copies are on the chosen days
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await page.getByTestId('week-strip').getByRole('button').nth(4).click() // Friday
  await expect(page.getByText('Toast').first()).toBeVisible()
  await page.getByTestId('week-strip').getByRole('button').nth(3).click() // Thursday: not chosen
  await expect(page.getByRole('heading', { name: 'Tomorrow' })).toBeVisible()
  await expect(page.locator('[data-entry]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByTestId('week-strip').getByRole('button').nth(4).click()
  await expect(page.locator('[data-entry]')).toHaveCount(0)
})

test('edit entry: nothing changes before Save; copy to tomorrow via "Where to?"', async ({ page }) => {
  await seed(page)
  const noon = page.locator('[data-hour="12"]')
  await noon.getByRole('button', { name: 'Edit Toast' }).click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  // Same amount entry as when logging, with "Save"
  await expect(dlg.getByLabel('Amount', { exact: true })).toBeVisible()
  await expect(dlg.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
  // Change the hour, then close: asked, and nothing moved
  await dlg.getByRole('button', { name: /^When:/ }).click()
  await page.getByRole('dialog', { name: 'When?' }).getByRole('radio', { name: '18:00' }).click()
  await expect(dlg.getByRole('button', { name: /^When:/ })).toHaveText(/18:00/)
  await dlg.getByRole('button', { name: 'Close' }).click()
  const ask = page.getByRole('dialog', { name: 'Discard changes?' })
  await ask.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(noon.getByText('Toast')).toBeVisible()
  await expect(page.locator('[data-hour="18"]').getByText('Toast')).toHaveCount(0)

  // Copy to … → Tomorrow → Copy here: shows tomorrow with the entry; undo takes it away
  await noon.getByRole('button', { name: 'Edit Toast' }).click()
  await foodMenu(page, 'Copy to …')
  const where = page.getByRole('dialog', { name: 'Where to?' })
  await where.getByRole('radio', { name: 'Tomorrow' }).click()
  await where.getByRole('button', { name: 'Copy here' }).click()
  await expect(dayPill(page, localIso(1))).toHaveAttribute('aria-pressed', 'true')
  const copy = page.locator('[data-hour="12"] [data-entry]').filter({ hasText: 'Toast' })
  await expect(copy).toBeVisible()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(copy).toHaveCount(0)
})

test('swipe gestures with real touch: left deletes (undo), right copies, vertical still scrolls', async ({ page }) => {
  await seed(page)
  const entry = (name: string) => page.getByRole('button', { name: new RegExp(`^Edit ${name}`) }).first()
  // Fast, before the long press (which would start a drag)
  const swipeEntry = async (name: string, dx: number) => swipe(page, await centre(entry(name)), dx, { dy: 3, steps: 10 })

  // A short swipe left opens a delete button; tapping it deletes (undo)
  await swipeEntry('Toast', -160)
  await page.locator('[data-hour="12"]').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('Toast deleted')).toBeVisible()
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toBeVisible()

  // All the way across deletes at once
  await swipeEntry('Toast', -300)
  await expect(page.getByText('Toast deleted')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toBeVisible()

  // Right: "Where to?" to copy (a swipe is not a tap: the entry does not open)
  await swipeEntry('Haferflocken', 160)
  await expect(page.getByRole('dialog', { name: 'Where to?' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Log food' })).toHaveCount(0)
  await closeSheet(page)

  // A vertical drag over a card scrolls the page and neither swipes nor opens anything.
  const before = await page.evaluate(() => window.scrollY)
  const b = (await entry('Milch').boundingBox())!
  const t = await touch(page)
  await t('touchStart', b.x + 100, b.y + 10)
  for (let i = 1; i <= 8; i++) await t('touchMove', b.x + 100 + i, b.y + 10 - i * 25)
  await t('touchEnd', b.x + 108, b.y - 190)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('[data-hour="8"]').getByText('Milch 1,5 %')).toBeVisible()
})

test('backup reminder: shows when never backed up, "Later" hides it, export remembers the time', async ({ page }) => {
  await seed(page, undefined, { backedUp: false })
  await tab(page, 'Overview')
  // One place only: a line in "Up next" (not above the day card, not in More)
  await expect(page.getByTestId('today-card')).toBeVisible()
  const next = page.getByTestId('next-actions')
  await expect(next.getByText('Back up your data')).toBeVisible()
  await expect(next.getByText('Not backed up yet')).toBeVisible()
  await expect(next.getByRole('button', { name: 'Back up', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'All done' }).click()
  await expect(next).toHaveCount(0)

  await tab(page, 'More')
  await page.getByRole('button', { name: /^Backup/ }).click()
  await expect(page.getByText('No backup from this device yet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose folder' })).toBeVisible() // automatic backups (desktop Chromium)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save on this device' }).click()
  expect((await download).suggestedFilename()).toMatch(/^openmacro-backup-\d{4}-\d{2}-\d{2}\.json$/)
  await expect(page.getByText(/Last backup from this device:/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share…' })).toBeVisible()

  // A chosen file: its date only when it is a real time; "Restore" is then the one primary button
  const main = page.locator('main')
  await expect(main.locator('.btn-primary')).toHaveCount(1)
  const choose = (updatedAt: unknown) =>
    page.locator('input[type=file][accept="application/json,.json"]').setInputFiles({
      name: 'openmacro-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...syntheticState().state, updatedAt })),
    })
  await choose('yesterday')
  await expect(page.getByText(/^Backup from –: \d+ days, \d+ entries\.$/)).toBeVisible()
  await expect(main.locator('.btn-primary')).toHaveCount(1)
  await expect(main.locator('.btn-primary')).toHaveText('Restore')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await choose(8.64e15 + 1) // beyond the largest valid Date
  await expect(page.getByText(/^Backup from –:/)).toBeVisible()
  await choose(-1e15) // before year 0
  await expect(page.getByText(/^Backup from –:/)).toBeVisible()
  await choose(new Date(2026, 8, 18, 12).getTime())
  await expect(page.getByText(/^Backup from Sep 18, 2026:/)).toBeVisible()
})

test('spreadsheet import: preview, then merge keeps your other days', async ({ page }) => {
  // Mid-week, so yesterday is in the food log's week strip
  await page.clock.setFixedTime(MIDWEEK)
  await seed(page, MIDWEEK) // entries on the last three days
  const day = (offset: number) => localIso(offset, MIDWEEK)
  const csv = [
    '"Date","Time","Food Name","Serving Size","Serving Qty","Serving Weight (g)","Calories (kcal)","Fat (g)","Carbs (g)","Protein (g)"',
    `"${day(-1)}","09:00 AM","Kiwi","g","150","1","92","0.8","22","1.7"`,
  ].join('\n')
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Import Data/ }).click()
  await expect(page.getByRole('heading', { name: 'What is recognised' })).toBeVisible()
  const file = { name: 'export-test.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }
  // "Replace everything" asks in an app sheet and can be undone
  await page.locator('input[type=file][accept=".xlsx,.xls,.csv"]').setInputFiles(file)
  const preview = page.getByRole('group', { name: 'Import preview' })
  await preview.getByRole('button', { name: 'Replace everything' }).click()
  await page.getByRole('dialog', { name: 'Replace everything?' }).getByRole('button', { name: 'Replace everything' }).click()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  // Choosing the file writes nothing yet: the preview names range and counts
  await page.locator('input[type=file][accept=".xlsx,.xls,.csv"]').setInputFiles(file)
  await expect(preview.getByText('1 day · 1 entry · 1 new food')).toBeVisible()
  await expect(preview.getByText(/3 of your entries on those dates are replaced/)).toBeVisible()
  await preview.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(page.getByText('1 day, 1 entry and 1 food imported.')).toBeVisible()

  await tab(page, 'Journal')
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toBeVisible() // today: untouched
  await dayPill(page, day(-1)).click()
  await expect(page.locator('[data-hour="9"]').getByText('Kiwi')).toBeVisible() // yesterday: from the export
  await expect(page.getByText('Haferflocken')).toHaveCount(0)
})

test('first start: restore a backup file (moving from the browser to the app)', async ({ page }) => {
  await page.goto('./')
  const backup = JSON.stringify(syntheticState().state) // same shape as an exported backup
  await page
    .locator('input[type=file][accept="application/json,.json"]')
    .setInputFiles({ name: 'openmacro-backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await expect(page.locator('nav')).toBeVisible()
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toBeVisible()
})

test('health data CSV import (browser fallback for Health Connect) keeps manual values', async ({ page }) => {
  await seed(page)
  const day = (offset: number) => localIso(offset)
  const csv = ['date,steps,weight', `${day(-1)},9100,77.7`, `${day(-200)},8000,90.0`].join('\n')
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Health Connect/ }).click()
  await expect(page.getByText('Health Connect is available in the Android app.')).toBeVisible()
  await page.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles({ name: 'health.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  // Yesterday already has your own weigh-in and steps in the seed → kept; the old day is new → imported.
  await expect(page.getByRole('status')).toHaveText(/Imported 1 weigh-in, 1 step day · 2 of your own values kept/)
  await back(page)
  await page.getByRole('button', { name: /^Scale Weight/ }).click()
  await page.getByRole('button', { name: /^Show more/ }).click() // the old weigh-in is beyond the first 60
  await expect(page.getByText(/· imported/)).toHaveCount(1)

  // "Undo" takes the import back
  await back(page)
  await page.getByRole('button', { name: /^Health Connect/ }).click()
  await page.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles({ name: 'health.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByText('Already up to date · 2 of your own values kept')).toBeVisible() // nothing new: shown at the field
  const fresh = ['date,weight', `${day(-201)},91.0`].join('\n')
  await page.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles({ name: 'health.csv', mimeType: 'text/csv', buffer: Buffer.from(fresh) })
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await back(page)
  await page.getByRole('button', { name: /^Scale Weight/ }).click()
  await page.getByRole('button', { name: /^Show more/ }).click()
  await expect(page.getByText(/· imported/)).toHaveCount(1)
})

test('settings without data in the store still have "Undo": automatic backup off, error log cleared', async ({ page }) => {
  await page.goto('./')
  const state = syntheticState()
  ;(state.state.settings as Record<string, unknown>).autoBackupFolder = 'Backups'
  await writeState(page, state)
  await page.reload()
  await tab(page, 'More')
  // The error comes through the app's own path (window 'error' → store/errorLog). Writing it straight into
  // IndexedDB raced with the running app's own write of that key and lost the entry on a slow CI runner.
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'Boom in a test' })))

  await page.getByRole('button', { name: /^Backup/ }).click()
  await expect(page.getByText('Weekly into “Backups”', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Turn off' }).click()
  await expect(page.getByRole('button', { name: 'Choose folder' })).toBeVisible()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Weekly into “Backups”', { exact: false })).toBeVisible()
  await back(page)

  await page.getByRole('button', { name: /^Device & Data/ }).click()
  await expect(page.getByText('Boom in a test')).toBeVisible()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(page.getByText('No errors recorded.')).toBeVisible()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Boom in a test')).toBeVisible()
  // The log is back on the device, not only on screen. Its write runs in the background, so wait for it
  // instead of reloading into it.
  await expect.poll(() => readErrorLog(page)).toEqual(['Boom in a test'])
  await page.reload()
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Device & Data/ }).click()
  await expect(page.getByText('Boom in a test')).toBeVisible()
})

test('own units, nutrition corrections with reset, and the food manager', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click()

  // 6.1 own unit
  await foodMenu(page, 'Add Unit')
  await dlg.getByLabel('Unit name').fill('slice')
  await dlg.getByLabel('Grams per unit').fill('30')
  await dlg.getByRole('button', { name: 'Add', exact: true }).click()
  await dlg.getByRole('button', { name: 'Done' }).click()
  await dlg.getByRole('button', { name: /Unit Toast$/ }).click()
  await dlg.getByRole('radio', { name: /^slice/ }).click()
  await dlg.getByLabel('Amount').fill('2')
  await expect(dlg.getByText('156', { exact: true })).toBeVisible() // 60 g × 2.6 kcal/g

  // 6.2 correct nutrition, then reset
  await foodMenu(page, 'Edit Nutrition')
  // The panel shares the food editor's fields (kcal, Protein, Fat, Carbs per 100 g).
  await typeOnPad(dlg.getByRole('region', { name: 'Edit nutrition' }).getByLabel('kcal', { exact: true }), '250')
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg.getByTestId('edited-note')).toBeVisible()
  await expect(dlg.getByText('150', { exact: true })).toBeVisible()
  await dlg.getByTestId('edited-note').getByRole('button', { name: 'Reset' }).click()
  await expect(dlg.getByTestId('edited-note')).toHaveCount(0)
  await expect(dlg.getByText('156', { exact: true })).toBeVisible()
  await closeSheet(page)

  // 6.5 food manager: delete with undo
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Foods & Recipes/ }).click()
  await expect(page.locator('header h1')).toHaveText('Foods & Recipes')
  await page.getByLabel('Search foods').fill('milch')
  await page.getByRole('button', { name: 'Delete Milch 1,5 %' }).click()
  await expect(page.getByText('Nothing found.')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Delete Milch 1,5 %' })).toBeVisible()
})

test('logger and food pages: favorite, duplicate, unit, saved meal and its changes can be undone from the toast', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  const search = dlg.locator('input[type=search]')
  const undo = (text: string) => page.getByRole('status').filter({ hasText: text }).getByRole('button', { name: 'Undo' }).click()
  await search.pressSequentially('toast')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click()

  // Favorite
  const heart = dlg.getByRole('button', { name: 'Favorite' })
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await undo('Added to favorites')
  await expect(heart).toHaveAttribute('aria-pressed', 'false')

  // Own unit
  await foodMenu(page, 'Add Unit')
  await dlg.getByLabel('Unit name').pressSequentially('slice')
  await typeOnPad(dlg.getByLabel('Grams per unit'), '30')
  await dlg.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dlg.getByRole('button', { name: 'Remove unit slice' })).toBeVisible()
  await undo('Unit “slice” added')
  await expect(dlg.getByRole('button', { name: 'Remove unit slice' })).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Done' }).click()

  // Duplicate: undo removes the copy and returns to the original
  await foodMenu(page, 'Duplicate')
  await expect(dlg.getByRole('heading', { name: /^Toast \(copy\)/ })).toBeVisible()
  // The copy's page opens with the numpad, which covers the toast: close it first, as a person would.
  await page.getByTestId('numpad').getByRole('button', { name: 'Done', exact: true }).click()
  await undo('Duplicated')
  await expect(dlg.getByRole('heading', { name: /^Toast \(copy\)/ })).toHaveCount(0)
  await expect(dlg.getByRole('heading', { name: /^Toast/ })).toBeVisible()
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  await search.clear()
  await search.pressSequentially('toast')
  await expect(dlg.getByRole('button', { name: /^Toast \(copy\)/ })).toHaveCount(0)

  // Plate saved as a meal: undo, then save it for good
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await search.clear()
  await search.pressSequentially('milch')
  await dlg.getByRole('button', { name: /Milch.*to plate/ }).click()
  await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
  await dlg.getByRole('button', { name: 'Save as meal' }).click()
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await undo('Meal “Dinner” saved')
  await dlg.getByRole('button', { name: 'Back', exact: true }).click()
  await search.clear()
  await search.pressSequentially('dinner')
  await expect(dlg.getByRole('button', { name: /^Dinner/ })).toHaveCount(0)
  await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
  await dlg.getByRole('button', { name: 'Save as meal' }).click()
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Meal “Dinner” saved' })).toBeVisible()
  await dlg.getByRole('button', { name: 'Back', exact: true }).click()

  // The meal's page: one "‹" (in the sheet header), rename and remove a food, each undone
  await search.clear()
  await search.pressSequentially('dinner')
  await dlg.getByRole('button', { name: /^Dinner/ }).click()
  await expect(dlg.getByRole('heading', { name: 'Dinner', exact: true })).toBeVisible()
  await expect(dlg.getByRole('button', { name: /^Back/ })).toHaveCount(1)
  await dlg.getByRole('button', { name: 'Rename' }).click()
  const mealName = dlg.getByLabel('Meal name')
  await mealName.press('ControlOrMeta+a')
  await mealName.pressSequentially('Supper')
  await mealName.press('Enter')
  await expect(dlg.getByRole('heading', { name: 'Supper', exact: true })).toBeVisible()
  await undo('Saved')
  await expect(dlg.getByRole('heading', { name: 'Dinner', exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Edit foods' }).click()
  await dlg.getByRole('button', { name: 'Remove Toast' }).click()
  await expect(dlg.getByRole('heading', { name: '1 food', exact: true })).toBeVisible()
  await undo('Toast removed')
  await expect(dlg.getByRole('heading', { name: '2 foods', exact: true })).toBeVisible()
  await expect(dlg.getByRole('button', { name: 'Remove Toast' })).toBeVisible()
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  await expect(search).toBeVisible()
})

test('undo in the logger: meal to plate, new food, nutrition, To Custom; undo leaves another open food alone', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  const search = dlg.locator('input[type=search]')
  const undo = (text: string) => page.getByRole('status').filter({ hasText: text }).getByRole('button', { name: 'Undo' }).click()
  const closePad = () => page.getByTestId('numpad').getByRole('button', { name: 'Done', exact: true }).click()
  const openFood = async (q: string) => {
    await search.clear()
    await search.pressSequentially(q)
    await dlg
      .getByRole('button', { name: new RegExp(`^${q}`, 'i') })
      .first()
      .click()
    await closePad()
  }

  // Duplicate, then open another food: Undo removes the copy but leaves the other food's page open
  await openFood('toast')
  await foodMenu(page, 'Duplicate')
  await expect(dlg.getByRole('heading', { name: /^Toast \(copy\)/ })).toBeVisible()
  await closePad()
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  await openFood('haferflocken')
  await undo('Duplicated')
  await expect(dlg.getByRole('heading', { name: /^Haferflocken/ })).toBeVisible()

  // Nutrition saved, then undone
  await foodMenu(page, 'Edit Nutrition')
  await typeOnPad(dlg.getByRole('region', { name: 'Edit nutrition' }).getByLabel('kcal', { exact: true }), '500')
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg.getByTestId('edited-note')).toBeVisible()
  await undo('Nutrition saved')
  await expect(dlg.getByTestId('edited-note')).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Back to search' }).click()

  // New food: Undo removes it and returns to the search
  await search.clear()
  await dlg.getByRole('button', { name: 'New food' }).click()
  await dlg.getByRole('textbox', { name: /^Name/ }).pressSequentially('Undo Bread')
  await typeOnPad(dlg.getByLabel('kcal', { exact: true }), '240')
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg.getByRole('heading', { name: /^Undo Bread/ })).toBeVisible()
  await closePad()
  await undo('Saved')
  await expect(search).toBeVisible()
  await search.pressSequentially('undo bread')
  await expect(dlg.getByRole('button', { name: /^Undo Bread/ })).toHaveCount(0)

  // A meal and a recipe from the plate
  await search.clear()
  await search.pressSequentially('toast')
  await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
  await dlg.getByRole('button', { name: /^Plate · 1/ }).click()
  await dlg.getByRole('button', { name: 'Save as meal' }).click()
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await dlg.getByRole('button', { name: 'Save as recipe' }).click()
  await dlg.getByPlaceholder('Enter recipe name').pressSequentially('Toast Bowl')
  await dlg.getByRole('button', { name: 'Create Recipe' }).click()
  await closePad()

  // To Custom: Undo removes the custom food and returns to the recipe
  await foodMenu(page, 'To Custom')
  await closePad()
  await undo('Saved as custom food')
  await expect(dlg.getByRole('heading', { name: /^Toast Bowl/ })).toBeVisible()
  await expect(dlg.getByText('Ingredients', { exact: true })).toBeVisible()
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  await search.clear()
  await search.pressSequentially('toast bowl')
  await expect(dlg.getByRole('button', { name: /^Toast Bowl.*kcal/ })).toHaveCount(1)

  // Meal onto the plate: Undo restores the plate and the meal's use count
  await search.clear()
  await search.pressSequentially('dinner')
  await dlg.getByRole('button', { name: /^Dinner/ }).click()
  await expect(dlg.getByText(/^Used /)).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Add to Plate' }).click()
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible()
  await undo('Dinner added to plate')
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()
  await search.clear()
  await search.pressSequentially('dinner')
  await dlg.getByRole('button', { name: /^Dinner/ }).click()
  await expect(dlg.getByRole('heading', { name: 'Dinner', exact: true })).toBeVisible()
  await expect(dlg.getByText(/^Used /)).toHaveCount(0)
})

test('overview, journal, data managers and plan: every change can be undone from the toast', async ({ page }) => {
  await seed(page)
  const state = async () =>
    (await readState(page))!.state as { days: Record<string, { scaleWeight: number | null; calories: number | null }> } & {
      meals?: unknown[]
      settings: { program?: unknown; proteinGPerKg: number }
    }
  const undo = () => page.getByRole('status').getByRole('button', { name: 'Undo' }).click()

  // Weekly report "Done"
  await tab(page, 'Overview')
  const report = page.getByRole('region', { name: 'Weekly report' })
  await report.getByRole('button', { name: 'Done' }).click()
  await expect(report).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Weekly report hidden')
  await undo()
  await expect(report).toBeVisible()

  // Hour menu → "Save as meal"
  await tab(page, 'Journal')
  await page.getByRole('button', { name: 'Hour menu 08:00' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Save as meal/ })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Meal “Breakfast” saved')
  await expect.poll(async () => (await state()).meals?.length ?? 0).toBe(1)
  await undo()
  await expect.poll(async () => (await state()).meals?.length ?? 0).toBe(0)

  // Data manager: a new weigh-in on a day that has one replaces it; Undo brings the old value back
  const yesterday = localIso(-1)
  const old = (await state()).days[yesterday].scaleWeight
  expect(old).not.toBeNull()
  await tab(page, 'Overview')
  await page
    .getByRole('button', { name: /^Trend weight/ })
    .first()
    .click()
  await page.getByRole('button', { name: /^Scale Weight.*Manage data/ }).click()
  await page.getByRole('button', { name: 'Add weigh-in' }).click()
  const weighIn = page.getByRole('dialog')
  await weighIn.locator('input[type=date]').fill(yesterday)
  await expect(weighIn.getByText(/There is already a weigh-in for this day/)).toBeVisible()
  await typeOnPad(weighIn.getByLabel('Weight (kg)'), '77.7')
  await weighIn.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(async () => (await state()).days[yesterday].scaleWeight).toBe(77.7)
  await undo()
  await expect.poll(async () => (await state()).days[yesterday].scaleWeight).toBe(old)
  await back(page)
  await back(page)

  // Nutrition day: "For expenditure" and the daily total
  await page
    .getByRole('button', { name: /^Expenditure/ })
    .first()
    .click()
  await page.getByRole('button', { name: /^Nutrition Data/ }).click()
  await nutritionDay(page).click()
  const day = page.getByRole('dialog')
  await day.getByRole('radio', { name: 'Incomplete' }).click()
  await expect(page.getByRole('status')).toContainText('For expenditure: Incomplete')
  await undo()
  await expect(day.getByRole('radio', { name: 'Automatic' })).toHaveAttribute('aria-checked', 'true')
  await closeSheet(page)
  await page
    .getByRole('button', { name: /daily total only/ })
    .first()
    .click()
  await typeOnPad(day.getByLabel('kcal', { exact: true }), '1800')
  await day.getByRole('button', { name: 'Save daily total' }).click()
  const at1800 = async () => Object.values((await state()).days).filter((d) => d.calories === 1800).length
  await expect.poll(at1800).toBe(1)
  await undo()
  await expect.poll(at1800).toBe(0)
  await back(page)
  await back(page)

  // Program → "Apply and review check-in" → dismissed: nothing is stored
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  const program = page.getByRole('dialog')
  const sat = program.getByRole('region', { name: 'Calorie distribution' }).getByRole('button', { name: 'Sat' })
  await sat.click()
  await program.getByRole('button', { name: 'Apply and review check-in' }).click()
  await expect(page.getByRole('dialog', { name: 'Check-in' })).toBeVisible()
  await expect(page.getByRole('dialog').getByTestId('program-bars')).toBeVisible() // the preview shows the new program
  await closeSheet(page)
  expect((await state()).settings.program).toBeUndefined()
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  await expect(sat).toHaveAttribute('aria-pressed', 'false')
  // …and with "Apply" one Undo takes back the program and the check-in together
  await sat.click()
  await program.getByRole('button', { name: 'Apply and review check-in' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toBeVisible()
  await expect.poll(async () => (await state()).settings.program).toBeTruthy()
  await undo()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toHaveCount(0)
  await expect.poll(async () => (await state()).settings.program).toBeUndefined()
})

test('goal tile without a usable goal weight opens the goal sheet; program without a weigh-in is saved with undo', async ({ page }) => {
  // A loss goal whose goal weight equals its start weight: no progress to show, the tile asks for a goal weight
  const seeded = syntheticState()
  seeded.state.goals = [{ ...seeded.state.goals[0], goalWeight: seeded.state.goals[0].startWeight }]
  await page.goto('./')
  await writeState(page, seeded)
  await page.reload()
  await tab(page, 'Overview')
  const tile = page.getByRole('button', { name: /^Goal Progress/ })
  await expect(tile).toContainText('Set goal weight')
  await tile.click()
  await expect(page.getByRole('dialog', { name: 'Edit Goal' })).toBeVisible()
  await closeSheet(page)

  // No weigh-in at all: the check-in has nothing to apply, so "Apply and review check-in" saves right away (with undo)
  const noWeights = syntheticState()
  for (const d of Object.values(noWeights.state.days) as { scaleWeight: number | null; fatPercent: number | null }[]) {
    d.scaleWeight = null
    d.fatPercent = null
  }
  await writeState(page, noWeights)
  await page.reload()
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  await page.getByRole('dialog').getByRole('region', { name: 'Calorie distribution' }).getByRole('button', { name: 'Sat' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply and review check-in' }).click()
  await expect(page.getByRole('dialog').getByText('Log a weight first so trend and expenditure can be calculated.')).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Saved')
  const program = async () => ((await readState(page))!.state.settings as { program?: unknown }).program
  await expect.poll(program).toBeTruthy()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect.poll(program).toBeUndefined()
})

test('up next: with weigh-in and check-in both due, only the first carries the primary button', async ({ page }) => {
  const now = new Date(MIDWEEK)
  await page.clock.setFixedTime(now)
  await seed(page, now)
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Start check-in' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toBeVisible()
  await page.waitForTimeout(400) // the store writes a moment later
  await page.clock.setFixedTime(new Date(now.getTime() + 8 * 86_400_000))
  await page.reload()
  await tab(page, 'Overview')
  const next = page.getByTestId('next-actions')
  await expect(next.getByRole('button', { name: 'Log weight' })).toBeVisible()
  await expect(next.getByRole('button', { name: 'Check in', exact: true })).toBeVisible()
  await expect(next.locator('.btn-primary')).toHaveCount(1)
})

test('custom program: more calories on the weekend, same weekly total; diet break', async ({ page }) => {
  await seed(page)
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  const dlg = page.getByRole('dialog')
  const dist = dlg.getByRole('region', { name: 'Calorie distribution' })
  await dist.getByRole('button', { name: 'Sat' }).click()
  await dist.getByRole('button', { name: 'Sun' }).click()
  await expect(dist.getByText('Higher days', { exact: true })).toBeVisible()
  await expect(dist.getByText(/Other days: −120 kcal each/)).toBeVisible()
  await dlg.getByRole('button', { name: 'Apply and review check-in' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  // Strategy bars: weekend 300 kcal above the weekdays' 120 below
  const kcal = await page.getByTestId('daily-targets').getByTestId('program-bar-kcal').allInnerTexts()
  const n = kcal.map((v) => Number(v.replace(/\D/g, '')))
  expect(n[5] - n[0]).toBe(420)
  expect(n.reduce((a, b) => a + b, 0)).toBe(7 * (n[0] + 120)) // weekly total = 7 × the uniform target

  // Diet break: its own sheet with a preview; starting it applies maintenance at once (check-in included)
  await page.getByRole('button', { name: 'Take a diet break …' }).click()
  const brk = page.getByRole('dialog', { name: 'Diet break' })
  await brk.getByRole('radio', { name: '2 wk' }).click()
  await expect(brk.getByTestId('diet-break-preview')).toContainText(/Maintenance until .*: [\d,]+ kcal/)
  await brk.getByRole('button', { name: 'Start break' }).click()
  await expect(page.getByTestId('diet-break')).toContainText('maintenance calories')
  await page.getByTestId('diet-break').getByRole('button', { name: 'End break' }).click()
  await expect(page.getByTestId('diet-break')).toHaveCount(0)
})

test('diet break: before it the preview uses the goal rate; starting it checks in at the calories its preview showed', async ({ page }) => {
  await seedAtNoon(page)
  await tab(page, 'Plan')
  const basis = (sheet: ReturnType<Page['getByRole']>) => sheet.getByText(/^Based on: /)
  // Before the break the preview uses the goal's rate (signed with a real minus).
  await page.getByRole('button', { name: 'Start check-in' }).click()
  const before = page.getByRole('dialog', { name: 'Check-in' })
  await expect(basis(before)).toHaveText(/ · −0\.5 %\/week$/)
  await closeSheet(page)

  // Starting the break checks in at maintenance: the targets show the calories its preview named.
  await page.getByRole('button', { name: 'Take a diet break …' }).click()
  const brk = page.getByRole('dialog', { name: 'Diet break' })
  await brk.getByRole('radio', { name: '2 wk' }).click()
  const preview = (await brk.getByTestId('diet-break-preview').textContent()) ?? ''
  const shown = preview.match(/: ([\d,]+) kcal/)?.[1]
  expect(shown).toBeTruthy()
  await brk.getByRole('button', { name: 'Start break' }).click()
  await expect(page.getByTestId('diet-break')).toContainText('maintenance calories')
  await expect(page.getByTestId('daily-targets').locator('dd').first()).toHaveText(shown!)
})

test.describe('German', () => {
  test.use({ locale: 'de-DE' })

  test('long German labels fit at 375 px; the sheet button is a 44 px target', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await seedAtNoon(page)
    const fits = (el: Locator) => el.evaluate((e) => e.scrollWidth <= e.clientWidth)
    const atLeast44 = async (el: Locator) => {
      const box = (await el.boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    await page.getByLabel('Essen um 18:00 eintragen').click()
    const dlg = page.getByRole('dialog', { name: 'Essen eintragen' })
    await atLeast44(dlg.getByRole('button', { name: 'Schließen', exact: true }))
    await dlg.locator('input[type=search]').pressSequentially('toast')
    await dlg
      .getByRole('button', { name: /^Toast/ })
      .first()
      .click()
    const pad = page.getByTestId('numpad')
    await pad.getByRole('button', { name: 'Fertig', exact: true }).click()
    await expect(pad).toHaveCount(0)
    await atLeast44(dlg.getByRole('button', { name: 'Zurück zur Suche', exact: true }))

    // "Eingabe nach": the unit reads in full; the thumb sits under the chosen segment.
    const by = dlg.getByRole('radiogroup', { name: 'Eingabe nach' })
    const unit = by.getByRole('radio').first()
    await expect(unit.locator('span').first()).toHaveText('Portion')
    expect(await fits(unit.locator('span').first())).toBe(true)
    const thumb = by.locator('.segmented-thumb')
    for (const name of ['Kalorien', 'Kohlenhydrate', 'Menge']) {
      const radio = by.getByRole('radio', { name, exact: true })
      await radio.click()
      await expect(radio).toHaveAttribute('aria-checked', 'true')
      await expect
        .poll(async () => {
          const [t, r] = [(await thumb.boundingBox())!, (await radio.boundingBox())!]
          return Math.abs(t.x - r.x) < 1.5 && Math.abs(t.width - r.width) < 1.5
        })
        .toBe(true)
    }

    // Nutrients per 100 g: "Kohlenhydrate" in full above its field.
    await dlg.getByRole('button', { name: 'Zurück zur Suche', exact: true }).click()
    await dlg.getByRole('button', { name: 'Neues Lebensmittel' }).click()
    const carbs = dlg.getByText('Kohlenhydrate', { exact: true })
    await expect(carbs).toBeVisible()
    expect(await fits(carbs)).toBe(true)
  })

  test('the app follows a German browser: texts, numbers and the language switch', async ({ page }) => {
    await seed(page)
    await expect(page.getByRole('heading', { name: 'Heute', exact: true })).toBeVisible()
    await tab(page, 'Übersicht')
    await expect(page.getByRole('heading', { name: 'Woche', exact: true })).toBeVisible()
    await tab(page, 'Plan')
    await expect(page.getByRole('heading', { name: 'Plan', exact: true })).toBeVisible()
    await tab(page, 'Mehr')
    for (const p of ['Daten importieren', 'Backup', 'Erinnerungen', 'Speicher & Sync', 'Algorithmus', 'Gerät & Daten']) {
      await page.getByRole('button', { name: new RegExp(`^${p}`) }).click()
      await expect(page.locator('header h1')).toHaveText(p)
      await page.getByRole('button', { name: 'Zurück', exact: true }).click()
    }
    // Groups with headings; appearance and language in the first one
    await expect(page.getByRole('heading', { name: 'App', exact: true })).toBeVisible()
    for (const g of ['Deine Daten', 'Verbindungen', 'Für Fortgeschrittene']) await expect(page.getByRole('heading', { name: g, exact: true })).toBeVisible()
    // Switch to English and back
    await page.getByLabel('Sprache').selectOption('en')
    await expect(page.getByRole('heading', { name: 'More', exact: true })).toBeVisible()
    await page.getByLabel('Language').selectOption('')
    await expect(page.getByRole('heading', { name: 'Mehr', exact: true })).toBeVisible()

    // Numbers in a hint with the German thousands separator
    await page.getByRole('switch', { name: 'Wasser erfassen' }).click()
    const pad = page.getByTestId('numpad')
    await page.getByLabel('Tagesziel Wasser (ml)').click()
    for (const k of '20000') await pad.getByRole('button', { name: k, exact: true }).click()
    await pad.getByRole('button', { name: 'Fertig', exact: true }).click()
    await expect(page.getByText('Zwischen 250 und 10.000 ml')).toBeVisible()

    // The sync state in words, not as the internal value
    await page.getByRole('button', { name: /^Speicher & Sync/ }).click()
    await expect(page.getByText('Status: lokal')).toBeVisible()
    await page.getByRole('radio', { name: /^Eigener Sync-Server/ }).click()
    await expect(page.getByText(/^Status: (wartet|wird synchronisiert|synchronisiert|Fehler)/)).toBeVisible()
  })
})

test('repo-analysis features: quick amounts, manual targets, water, Cronometer import, CSV export', async ({ page }) => {
  await seedAtNoon(page)
  // Quick amounts + day total on the food page
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('haferflocken')
  await dlg
    .getByRole('button', { name: /^Haferflocken/ })
    .first()
    .click()
  await dlg.getByRole('group', { name: 'Common sizes' }).getByRole('button', { name: '50', exact: true }).click()
  await expect(dlg.getByLabel('Amount')).toHaveValue('50')
  await expect(dlg.getByTestId('day-total')).toContainText('(+186)')
  await closeSheet(page)

  // Manual targets
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Manual' }).click()
  const manual = page.getByRole('region', { name: 'Manual targets' })
  await typeOnPad(manual.getByLabel('Calories'), '2000')
  await typeOnPad(manual.getByLabel('Protein'), '160')
  await typeOnPad(manual.getByLabel('Fat'), '60')
  await expect(page.getByTestId('manual-carbs')).toContainText('Carbs: 205 g')
  // Nothing is applied before "Save"
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await tab(page, 'Journal')
  await expect(page.getByText('/ 2,000').first()).toBeVisible()

  // Water
  await tab(page, 'More')
  await page.getByRole('switch', { name: 'Water tracking' }).check()
  await tab(page, 'Journal')
  const values = page.getByTestId('day-values')
  await values.getByRole('button', { name: /^Water: 0 ml/ }).click()
  await values.getByRole('button', { name: /^Water: 250 ml/ }).click()
  await expect(values).toContainText('500 ml')
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(values).toContainText('250 ml')

  // Cronometer import (servings.csv)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Import Data/ }).click()
  const csv = 'Day,Time,Group,Food Name,Amount,Energy (kcal),Protein (g),Carbs (g),Fat (g)\n2026-01-05,,Lunch,Lentil soup,300.00 g,330,21,48,4\n'
  await page.locator('input[type=file][accept=".xlsx,.xls,.csv"]').setInputFiles({ name: 'servings.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByRole('group', { name: 'Import preview' }).getByText('1 day · 1 entry · 1 new food')).toBeVisible()
  await page.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(page.getByText(/imported\.$/)).toBeVisible()

  // CSV export (download in the browser)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Backup/ }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Daily values' }).click()
  expect((await download).suggestedFilename()).toMatch(/^openmacro-days-\d{4}-\d{2}-\d{2}\.csv$/)
})

test('More: appearance tiles apply at once; algorithm reset; deleting everything asks in an app sheet', async ({ page }) => {
  await seed(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Appearance/ }).click()
  await page.getByRole('radio', { name: 'Sand', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sand')
  await page.getByRole('radio', { name: /^Automatic Follows the system: dark/ }).click()
  await back(page)
  await page.getByRole('button', { name: /^Algorithm/ }).click()
  await expect(page.getByText('These values steer how your expenditure is estimated.', { exact: false })).toBeVisible()
  const window = page.getByLabel('Window in days')
  await typeOnPad(window, '99') // "Done" leaves the field: the value is checked and saved
  await expect(page.getByText('Between 7 and 28')).toBeVisible()
  await typeOnPad(window, '21')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  // One value has its own "Undo"
  await expect(page.getByRole('status').filter({ hasText: 'Window in days saved' })).toBeVisible()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(window).toHaveValue('')
  await typeOnPad(window, '21')
  await expect(window).toHaveValue('21')
  await page.getByRole('button', { name: 'Reset to defaults' }).click()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Window in days')).toHaveValue('21')
  await back(page)
  await page.getByRole('button', { name: /^Device & Data/ }).click()
  await page.getByRole('button', { name: 'Reset all data' }).click()
  const ask = page.getByRole('dialog', { name: 'Delete all local data?' })
  await expect(ask.getByRole('button', { name: 'Delete everything on this device' })).toBeVisible()
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await expect(ask).toHaveCount(0)
})

test('a failed backup stops the reset: nothing is deleted until the user says so again', async ({ page }) => {
  // The only way back from a reset is that backup file, so make writing it fail.
  await page.addInitScript(() => {
    const orig = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (obj: Blob | MediaSource) => {
      if (obj instanceof Blob && obj.type === 'application/json') throw new Error('no file access')
      return orig(obj)
    }
  })
  await seedAtNoon(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Device & Data/ }).click()
  const counts = page.getByText(/days · .* food logs/)
  const [before] = (await counts.innerText()).split('\n') // "90 days · 9 food logs · …", without the storage line under it
  await page.getByRole('button', { name: 'Reset all data' }).click()
  await page.getByRole('dialog', { name: 'Delete all local data?' }).getByRole('button', { name: 'Delete everything on this device' }).click()

  const warn = page.getByRole('dialog', { name: 'Delete without a backup?' })
  await expect(warn.getByText(/Nothing has been deleted yet/)).toBeVisible()
  await warn.getByRole('button', { name: 'Keep the data' }).click()
  await expect(warn).toHaveCount(0)
  await expect(counts).toContainText(before)

  // Saying it a second time deletes anyway.
  await page.getByRole('button', { name: 'Reset all data' }).click()
  await page.getByRole('dialog', { name: 'Delete all local data?' }).getByRole('button', { name: 'Delete everything on this device' }).click()
  await page.getByRole('dialog', { name: 'Delete without a backup?' }).getByRole('button', { name: 'Delete anyway' }).click()
  await expect(page.getByRole('button', { name: /^Start fresh/ })).toBeVisible()
})

test('kJ: every energy number follows the unit', async ({ page }) => {
  await seedAtNoon(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Units/ }).click()
  await page.getByRole('radio', { name: 'kJ', exact: true }).click()
  await back(page)
  // Allowed: the fat share ("% of kcal") and the algorithm's internal parameters.
  const leftover = async (where: string) => {
    // biome-ignore lint/performance/useDomNodeTextContent: Playwright's innerText keeps the visible line breaks
    const text = await page.locator('body').innerText()
    const hits = text.split('\n').filter((l) => /\bkcal\b/.test(l) && !/% of kcal|kcal\/kg|kcal\/step|Δ\/day \(kcal\)|Below 800 kcal/.test(l))
    expect(hits, `${where}: ${hits.join(' | ')}`).toEqual([])
  }
  await tab(page, 'Journal')
  await expect(page.getByText(/\/ 8[,.]?\d{3}/).first()).toBeVisible() // targets around 2,000 kcal ≈ 8,400 kJ
  await leftover('food log')
  await tab(page, 'Overview')
  await leftover('dashboard')
  await page
    .getByRole('button', { name: /^Expenditure/ })
    .first()
    .click()
  await leftover('expenditure')
  await back(page)
  await tab(page, 'Plan')
  await leftover('strategy')
  await page.getByRole('button', { name: 'Start check-in' }).click()
  await leftover('check-in')
  await closeSheet(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await leftover('search')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click()
  await expect(dlg.getByTestId('day-total')).toContainText('kJ')
  await leftover('food page')
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  await dlg.getByRole('button', { name: 'Quick entry' }).click()
  await leftover('quick add')
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  await dlg.getByRole('button', { name: 'New recipe' }).click()
  await leftover('recipe builder')
  await closeSheet(page)
  await page.getByLabel('Edit day').click()
  await leftover('day sheet')
  await closeSheet(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Nutrition Data/ }).click()
  await leftover('nutrition data')
  await nutritionDay(page).click()
  await leftover('nutrition day')
  await closeSheet(page)
  await back(page)
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Manual' }).click()
  await leftover('manual targets')
})

test('food log swipe between days, × / ÷ amounts, fat share minimum', async ({ page }) => {
  await seedAtNoon(page)
  // Swipe left across the hours (not on an entry) → next day; right → back
  const shown = page.getByTestId('week-strip').getByRole('button', { pressed: true })
  const today = localIso(0, MIDWEEK)
  await expect(shown).toHaveAttribute('data-date', today)
  const swipeDay = async (dx: number) => {
    const { y } = await centre(page.locator('[data-hour="15"]'))
    await swipe(page, { x: dx < 0 ? 330 : 40, y }, dx)
  }
  await swipeDay(-200)
  await expect(shown).not.toHaveAttribute('data-date', today)
  await swipeDay(200)
  await expect(shown).toHaveAttribute('data-date', today)

  // 150 ÷ 2 on the food page
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('haferflocken')
  await dlg
    .getByRole('button', { name: /^Haferflocken/ })
    .first()
    .click()
  // Touch device: the in-app numpad opens instead of the system keyboard; × / ÷ live on the pad.
  const amount = dlg.getByLabel('Amount', { exact: true })
  await amount.click()
  const pad = page.getByTestId('numpad')
  await expect(pad).toBeVisible()
  await expect(amount).toHaveAttribute('inputmode', 'none')
  for (const k of ['1', '5', '0']) await pad.getByRole('button', { name: k, exact: true }).click()
  await pad.getByRole('button', { name: 'Divide' }).click()
  await expect(amount).toBeFocused()
  await expect(amount).toHaveValue('150 ÷ ')
  await pad.getByRole('button', { name: '2', exact: true }).click()
  await expect(dlg.getByTestId('amount-result')).toHaveText('= 75')
  await expect(dlg.getByTestId('day-total')).toContainText('(+279)') // 75 g × 3.72 kcal/g
  // Back closes the pad first (the calculation becomes its result), then the food page.
  await page.goBack()
  await expect(pad).toHaveCount(0)
  await expect(amount).toHaveValue('75')
  // Tapping the field: the whole value counts as selected (own highlight, no native selection and so no system
  // menu); the first key replaces it
  await amount.click()
  await expect(pad).toBeVisible()
  await expect(amount).toHaveAttribute('data-fresh', 'true')
  expect(await amount.evaluate((el: HTMLInputElement) => el.selectionStart === el.selectionEnd)).toBe(true)
  await pad.getByRole('button', { name: '5', exact: true }).click()
  await expect(amount).toHaveValue('5')
  await expect(amount).not.toHaveAttribute('data-fresh')
  await page.goBack()
  await closeSheet(page)

  // Fat share cannot go below the 0.7 g/kg minimum
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  const fat = page.getByRole('dialog').getByRole('slider', { name: /Fat share/ })
  const min = Number(await fat.getAttribute('min'))
  expect(min).toBeGreaterThan(0.15)
  expect(Number(await fat.inputValue())).toBeGreaterThanOrEqual(min) // the slider can't go lower
  await expect(page.getByRole('dialog').getByText(new RegExp(`At least ${Math.round(min * 100)} % here`))).toBeVisible()
  await closeSheet(page)
})

test('weight sheet starts today with a date picker; goal editor; program update', async ({ page }) => {
  await seed(page)
  // + → Weight: always today, another day can be picked
  await otherDayPill(page).click() // look at another day in the food log first
  await quickAction(page, 'Weight')
  const dlg = page.getByRole('dialog')
  await expect(dlg.getByRole('button', { name: /^Date:/ })).toContainText('Today')
  await dlg.getByTestId('weight-date').fill(localIso(-1))
  await expect(dlg.getByRole('button', { name: /^Date:/ })).toContainText('Yesterday')
  await closeSheet(page)

  // Goal editor: target weight → end date; rate in kg ↔ %
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Change goal' }).click()
  const goal = page.getByRole('dialog')
  await goal.getByRole('radio', { name: 'Lose', exact: true }).click()
  await goal.getByLabel('Goal weight').fill('70')
  await goal.getByLabel('Goal weight').press('Enter')
  await expect(goal.getByTestId('goal-end')).not.toHaveText('–')
  await expect(goal.getByTestId('goal-budget')).toContainText('kcal')
  await goal.getByLabel('kg Per Week').fill('1.5')
  await goal.getByLabel('kg Per Week').press('Enter')
  await expect(goal.getByTestId('goal-pace')).toHaveText('Faster (Use Caution)')
  // Target weight from a body-fat goal: the lean mass stays, so the goal weight follows the wanted body fat
  await goal.getByText('Set via body fat').click()
  await goal.getByLabel('Body fat now').fill('30')
  await goal.getByLabel('Body fat now').press('Enter')
  await goal.getByLabel('Target body fat').fill('12')
  await goal.getByLabel('Target body fat').press('Enter')
  await expect(goal.getByTestId('goal-fat-result')).toContainText('kg')
  await expect(goal.getByLabel('Goal weight')).not.toHaveValue('70')
  await expect(goal.getByTestId('goal-end')).not.toHaveText('–')
  await closeSheet(page)

  // Program update: bars, what changed, accept
  await page.getByRole('button', { name: 'Start check-in' }).click()
  const upd = page.getByRole('dialog')
  await expect(upd.getByRole('heading', { name: /^(New daily targets|Your targets stay the same)$/ })).toBeVisible()
  await expect(upd.getByTestId('checkin-changes').locator('tbody tr')).toHaveCount(4)
  await upd.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toBeVisible()
})

test('metric pages: nutrient, macros, steps, scale weight, goal progress, habits', async ({ page }) => {
  await seed(page)
  await tab(page, 'Overview')
  const open = async (name: RegExp | string) => {
    await page.getByRole('button', { name }).first().click()
  }
  // Protein: today with contributors, daily list
  await open(/^Protein .*Today/)
  await expect(page.locator('header h1')).toHaveText('Protein')
  await expect(page.getByTestId('nutrient-today')).toContainText('g')
  await expect(page.getByText('Top 3 Contributors')).toBeVisible()
  await back(page)
  // Macros
  await open(/^Macros .*Last 7 days/)
  await expect(page.locator('header h1')).toHaveText('Macros')
  await back(page)
  // Steps
  await open(/^Steps .*Last 7 days/)
  await expect(page.locator('header h1')).toHaveText('Steps')
  await back(page)
  // Scale weight: edit a weigh-in opens the weight sheet on that day
  await open(/^Scale Weight .*Last 7 entries/)
  await expect(page.locator('header h1')).toHaveText('Scale Weight')
  await page
    .getByRole('button', { name: /^Edit weigh-in/ })
    .first()
    .click()
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Date:/ })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Delete weigh-in' })).toBeVisible()
  await closeSheet(page)
  await back(page)
  // Weigh-in habit: calendar and streak
  await open(/^Weigh-ins/)
  await expect(page.locator('header h1')).toHaveText('Weigh-In')
  await expect(page.getByTestId('habit-month').getByRole('img')).not.toHaveCount(0)
  await back(page)
  await open(/^Food Logging/)
  await expect(page.getByTestId('habit-streak')).toBeVisible()
  await back(page)

  // Goal progress: the typed goal weight is saved exactly (the ruler's glide must not change it)
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Change goal' }).click()
  const g = page.getByRole('dialog')
  await g.getByRole('radio', { name: 'Lose', exact: true }).click()
  await g.getByLabel('Goal weight').fill('80')
  await g.getByLabel('Goal weight').press('Enter')
  await g.getByRole('button', { name: 'Save' }).click()
  await tab(page, 'Overview')
  await open(/^Goal Progress/)
  await expect(page.getByTestId('goal-distance')).not.toHaveText(/–/)
  await expect(page.getByTestId('tile').filter({ hasText: 'Target Weight' })).toContainText('80')
  // The ETA always comes from the trend weight, also while the chart shows the scale weight (the default view).
  await expect(page.getByTestId('tile').filter({ hasText: 'Optimistic ETA' })).toContainText('based on trend weight.')
  await page.locator('svg[aria-label="Goal progress by week"]').click({ position: { x: 120, y: 200 } })
  await expect(page.getByTestId('waterfall-tip')).toContainText(/Week \d+/)
})

test.describe('motion', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('a weighted segmented thumb slides within its track (food page "Enter in")', async ({ page }) => {
    await seedAtNoon(page)
    await page.getByLabel('Log food at 18:00').click()
    const dlg = page.getByRole('dialog', { name: 'Log food' })
    await dlg.locator('input[type=search]').pressSequentially('toast')
    await dlg
      .getByRole('button', { name: /^Toast/ })
      .first()
      .click()
    const pad = page.getByTestId('numpad')
    await pad.getByRole('button', { name: 'Done', exact: true }).click()
    await expect(pad).toHaveCount(0)
    const by = dlg.getByRole('radiogroup', { name: 'Enter by' })
    // From the last segment to the wide first one and back: the thumb's box is sampled every frame.
    for (const name of ['Carbs', 'Amount']) {
      const sampling = by.evaluate(
        (track) =>
          new Promise<string[]>((resolve) => {
            const thumb = track.querySelector('.segmented-thumb')!
            const out: string[] = []
            const start = performance.now()
            const frame = () => {
              const t = thumb.getBoundingClientRect()
              const r = track.getBoundingClientRect()
              if (t.left < r.left - 1 || t.right > r.right + 1)
                out.push(`${Math.round(t.left)}–${Math.round(t.right)} outside ${Math.round(r.left)}–${Math.round(r.right)}`)
              if (performance.now() - start < 700) requestAnimationFrame(frame)
              else resolve(out)
            }
            requestAnimationFrame(frame)
          }),
      )
      await by.getByRole('radio', { name, exact: true }).click()
      expect(await sampling).toEqual([])
    }
  })

  test('sheets reach their end state without animation frames', async ({ page }) => {
    // A throttled WebView or a background tab may deliver no frames at all; sheets must still open and close.
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 0
    })
    await seed(page)
    await tab(page, 'Plan')
    await page.getByRole('button', { name: 'Change goal' }).click()
    const dlg = page.getByRole('dialog')
    await expect(dlg).toBeVisible()
    await page.waitForTimeout(1000)
    // Fully open: the panel rests without a transform.
    await expect(dlg.getByTestId('sheet-panel')).toHaveCSS('transform', 'none')
    // …and nothing inside it is left mid-slide (an inline transform is what the motion code writes)
    expect(await dlg.evaluate((d) => d.querySelectorAll('[style*="translate3d"]').length)).toBe(0)
    await closeSheet(page)
    await page.waitForTimeout(1000)
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
    await expect(page.getByTestId('sheet-panel')).toHaveCount(0)
    // Closed: no element anywhere keeps a slide transform
    expect(await page.evaluate(() => document.querySelectorAll('[style*="translate3d"]').length)).toBe(0)
  })

  test('detail pages slide in and can be swiped back (touch, from anywhere outside charts)', async ({ page }) => {
    await seed(page)
    await tab(page, 'Overview')
    await page.getByRole('button', { name: /^Expenditure .*Last 7 days/ }).click()
    await expect(page.getByTestId('detail-layer').locator('header h1')).toHaveText('Expenditure')
    // Settled: only the page is mounted (the screen below is not kept as a hidden second page)
    await expect(page.locator('header h1')).toHaveCount(1)
    const box = (await page.getByTestId('detail-layer').getByRole('main').boundingBox())!
    await swipe(page, { x: 40, y: box.y + 40 }, 240, { steps: 8 }) // on the average / difference header, not the chart
    await expect(page.getByTestId('detail-layer')).toHaveCount(0)
    await expect(page.locator('header h1')).toHaveText('Overview')
  })
})

test('up next: tapping the usual meal opens the logger to adjust it; amounts can be entered by kcal or a macro', async ({ page }) => {
  const now = new Date()
  now.setHours(8, 30, 0, 0)
  await page.clock.setFixedTime(now)
  await seed(page, new Date(now.getTime() - 86_400_000)) // yesterday: oats + milk at 08:00
  await tab(page, 'Overview')
  await page.getByRole('button', { name: /^Adjust .*Haferflocken.* before logging/ }).click()
  const dlg = page.getByRole('dialog')
  // Several foods: they wait on the plate with their usual amounts, nothing is logged yet
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible()
  await expect(page.locator('[data-hour="8"]').getByText('Haferflocken')).toHaveCount(0)

  // Enter by fat: the amount follows
  await dlg.locator('input[type=search]').fill('haferflocken')
  await dlg
    .getByRole('button', { name: /^Haferflocken/ })
    .first()
    .click()
  await dlg.getByRole('radio', { name: 'Fat', exact: true }).click()
  const field = dlg.getByLabel('Fat', { exact: true })
  await field.fill('7')
  await expect(dlg.getByTestId('amount-from-target')).toContainText('g')
  // biome-ignore lint/performance/useDomNodeTextContent: Playwright's Locator.innerText (rendered text), not the DOM property
  const grams = Number((await dlg.getByTestId('amount-from-target').innerText()).replace(/[^0-9.]/g, ''))
  expect(grams).toBeGreaterThan(0)
  await dlg.getByRole('radio', { name: 'Amount', exact: true }).click()
  await expect(dlg.getByLabel('Amount', { exact: true })).toHaveValue(String(grams))
})

test('phase 10: usual meal, today card, up next, day afterwards, weight stepper, folded hours', async ({ page }) => {
  // Mid-week at 08:30: the usual breakfast is due and yesterday is in the week strip
  const now = new Date(MIDWEEK)
  now.setHours(8, 30, 0, 0)
  await page.clock.setFixedTime(now)
  await seed(page, new Date(now.getTime() - 86_400_000)) // history up to yesterday: oats + milk at 08:00, toast at 12:00

  // Food log: the usual breakfast in one tap (undo in the toast)
  const card = page.getByTestId('next-meal')
  // Every food with its amount; the button names the time ([U-01])
  await expect(card).toContainText('Haferflocken80 g')
  await expect(card).toContainText('Milch 1,5 %250 ml')
  // Hiding can be undone ([U-03])
  await card.getByRole('button', { name: 'Hide for now' }).click()
  await expect(page.getByTestId('next-meal')).toHaveCount(0)
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(card).toBeVisible()
  // Empty day with the usual meal: one primary button on the page ("Log food"), "Log all" is secondary
  await expect(page.locator('main .btn-primary')).toHaveCount(1)
  await expect(card.locator('.btn-primary')).toHaveCount(0)
  await card.getByRole('button', { name: 'Log all · 08:00' }).click()
  await expect(page.locator('[data-hour="8"]').getByText('Haferflocken')).toHaveCount(1)
  await expect(page.getByTestId('next-meal')).toHaveCount(0) // the hour is used now
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('next-meal')).toBeVisible()

  // Dashboard: what is left today, and the usual meal under "Up next"
  await tab(page, 'Overview')
  await expect(page.getByTestId('today-card')).toContainText('Consumed')
  await expect(page.getByTestId('next-actions')).toContainText('As usual at 08:00')

  // Food page: − / + and "Today after logging"; the button names amount and time
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('haferflocken')
  await dlg
    .getByRole('button', { name: /^Haferflocken/ })
    .first()
    .click()
  await expect(dlg.getByText('Today after logging', { exact: true })).toBeVisible()
  const amount = dlg.getByLabel('Amount', { exact: true })
  const before = Number(await amount.inputValue())
  await dlg.getByRole('button', { name: 'More', exact: true }).click()
  await expect(amount).toHaveValue(String(before + 10))
  await expect(dlg.getByRole('button', { name: 'Log · 18:00' })).toBeVisible()
  // Activation without a pointer (keyboard, TalkBack, switch access) steps once too
  await dlg.getByRole('button', { name: 'More', exact: true }).press('Enter')
  await expect(amount).toHaveValue(String(before + 20))
  // With something on the plate, the food page only adds to it (and counts the plate in the day afterwards)
  await dlg.getByRole('button', { name: 'Add to Plate' }).click()
  await dlg.locator('input[type=search]').fill('milch')
  await dlg
    .getByRole('button', { name: /^Milch/ })
    .first()
    .click()
  await expect(dlg.getByRole('button', { name: 'Add to plate (2)' })).toBeVisible()
  await expect(dlg.getByText('Today after logging (with plate)', { exact: true })).toBeVisible()
  await closeSheet(page)

  // Weight sheet: + starts at the last weigh-in, with the trend afterwards
  await quickAction(page, 'Weight')
  // The field starts with the last value (normal text, not a placeholder) and the button names it ([W-01])
  const sheet = page.getByRole('dialog', { name: 'Weight' })
  const w = sheet.getByLabel('Scale weight')
  const last = await w.inputValue()
  expect(last).not.toBe('')
  await expect(sheet.getByTestId('weight-last')).toContainText('Last value:')
  await expect(sheet.getByRole('button', { name: `Save ${last} kg` })).toBeEnabled()
  await sheet.getByRole('button', { name: '0.1 kg more' }).click()
  expect(Number(await w.inputValue())).toBeCloseTo(Number(last) + 0.1, 5)
  await expect(page.getByTestId('weight-hint')).toContainText('Trend afterwards')
  // Empty field: nothing to save; steps below 1,000 are explained, not silently dropped
  await typeOnPad(w, '')
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await sheet.getByRole('button', { name: 'More values' }).click()
  await typeOnPad(sheet.getByLabel('Steps'), '500')
  await expect(sheet.getByText('Below 1,000 steps counts as not recorded.')).toBeVisible()
  await closeSheet(page)

  // Folded empty hours (yesterday: entries at 08 and 12) – tap to show them
  await page.getByLabel('Edit day').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Fold empty hours' }).click()
  await dayPill(page, localIso(-1, now)).click()
  // Copy into a folded hour: it lands there and the hour opens
  await page.getByRole('button', { name: 'Hour menu 08:00' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Copy hour' }).click()
  const where = page.getByRole('dialog', { name: 'Where to?' })
  await where.getByRole('radio', { name: 'Yesterday' }).click()
  await where.getByRole('radio', { name: '09:00' }).click()
  await where.getByRole('button', { name: 'Copy here' }).click()
  await expect(page.locator('[data-hour="9"]').getByText('Haferflocken')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  // Logging into a folded hour opens it; the rest of the run stays folded
  await expect(page.getByLabel('Log food at 09:00')).toBeVisible()
  await page.getByRole('button', { name: /^10:00 to 11:00, empty/ }).click()
  await expect(page.getByLabel('Log food at 10:00')).toBeVisible()
})

test('goal card names the goal once; body metrics header follows the selected measurement', async ({ page }) => {
  await seed(page)
  await tab(page, 'Overview')
  const card = page.getByRole('button', { name: /^Goal Progress/ })
  await expect(card).toContainText('→ 84 kg')
  // biome-ignore lint/performance/useDomNodeTextContent: Playwright's Locator.innerText (rendered text), not the DOM property
  expect(((await card.innerText()).match(/goal/gi) ?? []).length).toBe(1) // only the title
  await expect(card).not.toContainText(/Since 1 days|Since 0 days/)

  await page.getByRole('button', { name: /^Body Fat/ }).click()
  await expect(page.locator('header h1')).toHaveText('Body')
  const sub = page.locator('main p').first()
  await expect(sub).toContainText('Last measurement')
  const chart = page.locator('main svg').first()
  const box = (await chart.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height / 2)
  await expect(sub).not.toContainText('Last measurement') // the selected measurement's date (and weight, if any)
  await expect(sub).toContainText(/\w{3}, \w{3} \d{1,2}, \d{4}/)
})

test('OpenGym import: preview keeps your own weights, merge can be undone, back closes the sheet', async ({ page }) => {
  await seed(page) // weights on most days; none today
  const day = (offset: number) => localIso(offset)
  // The shape openGym writes ("Export backup (JSON)": its app state), made-up values.
  const backup = JSON.stringify({
    unit: 'kg',
    bodyweight: [
      { d: day(-1), w: 99, t: 1 }, // yesterday has your own weight → kept
      { d: day(0), w: 85.5, t: 2 },
    ],
    workouts: [
      {
        id: 'a',
        d: day(0),
        start: Date.now() - 3_600_000,
        end: Date.now(),
        name: 'Push',
        vol: 5200,
        entries: [{ id: 'bench', sets: [{ w: 80, r: 8, done: true }] }],
      },
    ],
    routines: [],
  })
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Import Data/ }).click()
  await page.getByRole('button', { name: 'Import from OpenGym' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from OpenGym' })
  await expect(sheet.getByRole('button', { name: 'Merge data' })).toBeDisabled()

  // Back button closes the sheet; the More page stays.
  await page.goBack()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Import Data' })).toBeVisible()

  await page.getByRole('button', { name: 'Import from OpenGym' }).click()
  await sheet.getByLabel('OpenGym backup file').setInputFiles({ name: 'opengym-backup.json', mimeType: 'application/json', buffer: Buffer.from('{broken') })
  await expect(sheet.getByRole('alert')).toHaveText('This is not a valid JSON file.')

  await sheet.getByLabel('OpenGym backup file').setInputFiles({ name: 'opengym-backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  const preview = sheet.getByRole('group', { name: 'Import preview' })
  await expect(preview).toContainText('Found 2 weigh-ins and 1 workout.')
  await expect(preview).toContainText('1 weight you entered yourself will be kept.')
  await expect(preview).toContainText('New or updated: 1 weigh-in, 1 workout.')
  await sheet.getByRole('button', { name: 'Merge data' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('OpenGym data merged: 1 weigh-in, 1 workout')).toBeVisible()

  // The weigh-in is there, yesterday's own weight untouched.
  const weights = async () => (await readState(page))!.state.days
  await expect.poll(async () => (await weights())[day(0)]?.scaleWeight).toBe(85.5)
  expect((await weights())[day(0)].workoutSummary?.volumeKg).toBe(5200)
  expect((await weights())[day(-1)].scaleWeight).not.toBe(99)

  // Undo restores the data from before the import.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await weights())[day(0)]?.scaleWeight ?? null).toBeNull()
  expect((await weights())[day(0)]?.workoutSummary).toBeUndefined()
})

test('imperial units: onboarding in ft/in and lb, weights shown in lb, switch back to metric in More', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /^Start fresh/ }).click()
  await page.getByRole('radio', { name: 'Imperial (lb, ft)' }).click()
  await typeOnPad(page.getByLabel('Age', { exact: true }), '30')
  await typeOnPad(page.getByLabel('Height: feet'), '5')
  await typeOnPad(page.getByLabel('Height: inches'), '11')
  await typeOnPad(page.getByLabel('Weight (lb)'), '176')
  const next = page.getByRole('button', { name: 'Next', exact: true })
  await next.click()
  await page.getByRole('radio', { name: /^Moderately active/ }).click()
  await next.click()
  await page.getByRole('radio', { name: 'Lose' }).click()
  await next.click()
  // Same person as 180 cm / 80 kg (5 ft 11 in = 180.3 cm, 176 lb = 79.8 kg): the metric onboarding's targets
  // up to rounding: protein and fat equal, calories and carbs within 1 (the imperial person is 0.3 cm taller, 0.2 kg lighter)
  const values = await page.getByTestId('onboarding-start').locator('dd').allInnerTexts()
  expect(values).toEqual(['2,331', '176', '65', '261'])
  const num = (v: string) => Number(v.replace(/,/g, ''))
  for (const [i, v] of values.entries()) expect(Math.abs(num(v) - num(METRIC_TARGETS[i])), `target ${i}`).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: /Let's go/ }).click()

  await tab(page, 'Overview')
  await expect(page.getByRole('button', { name: /Trend weight/ })).toContainText('176 lb')

  // The weight sheet works in lb and stores kg.
  // The weight sheet works in lb (today's onboarding weight is filled in) and stores kg.
  await page.getByRole('button', { name: /^Scale Weight .*Last 7 entries/ }).click()
  await page.getByRole('button', { name: 'Add weigh-in' }).click()
  const sheet = page.getByRole('dialog', { name: 'Weight' })
  await expect(sheet.getByText('lb', { exact: true })).toBeVisible()
  await expect(sheet.getByLabel('Scale weight')).toHaveValue('176.0')
  await typeOnPad(sheet.getByLabel('Scale weight'), '175.2')
  await sheet.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('175.2 lb').first()).toBeVisible()
  await back(page)
  await expect(page.getByRole('button', { name: /^Scale Weight .*Last 7 entries/ })).toContainText('175.2 lb')

  await tab(page, 'More')
  await page.getByRole('button', { name: /^Units/ }).click()
  await page.getByRole('radio', { name: 'Metric (kg, cm)' }).click()
  await tab(page, 'Overview')
  await expect(page.getByRole('button', { name: /^Scale Weight .*Last 7 entries/ })).toContainText('79.5 kg')
})

test('several weigh-ins a day: both kept with their time, the chosen one counts', async ({ page }) => {
  await seed(page)
  const day = localIso(-200) // before the seed: no own weight
  const csv = ['time,weight', `${day}T07:10:00,80.0`, `${day}T21:30:00,81.0`].join('\n')
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Health Connect/ }).click()
  await page.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles({ name: 'scale.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByText(/^Imported 1 weigh-in/)).toBeVisible()

  const showDay = async () => {
    await back(page)
    await tab(page, 'Overview')
    await page.getByRole('button', { name: /^Scale Weight .*Last 7 entries/ }).click()
    await page.getByRole('button', { name: /^Show more/ }).click()
    return page.getByTestId('weigh-in-row').filter({ has: page.getByTestId('weigh-in-readings') })
  }
  let row = await showDay()
  await expect(row).toContainText('07:10 80.0 ↓ · 21:30 81.0 ↓')
  await expect(row).toContainText(/^80\.0 kg/)

  await back(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Health Connect/ }).click()
  await page.getByLabel('Several weigh-ins a day').selectOption('last')
  row = await showDay()
  await expect(row).toContainText(/^81\.0 kg/)
})

/** More → Logging: both shortcuts start off and are switched on there. */
async function switchOn(page: import('@playwright/test').Page, name: string) {
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Logging/ }).click()
  const sw = page.getByRole('switch', { name })
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await back(page)
  await tab(page, 'Journal')
}

test('scan to plate setting: hits land on the plate, the scanner stays open', async ({ page }) => {
  await seedAtNoon(page)
  await page.route('**/api/v2/product/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        status: 1,
        product: {
          code: route
            .request()
            .url()
            .match(/product\/(\d+)/)![1],
          product_name: 'Scan Yoghurt',
          nutriments: { 'energy-kcal_100g': 60, proteins_100g: 4, carbohydrates_100g: 5, fat_100g: 2 },
        },
      }),
    }),
  )
  await switchOn(page, 'Put scans straight on the plate')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Scan barcode' }).click()
  await scanBarcode(dlg, '4000000000011')
  await expect(page.getByRole('status')).toContainText('Scan Yoghurt is on the plate')
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()
  await expect(dlg.getByLabel('Barcode', { exact: true })).toBeVisible() // still scanning
  await scanBarcode(dlg, '4000000000011') // a known product now: found in the catalog
  await expect(dlg.getByText('Plate · 2', { exact: true })).toBeVisible()
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(dlg.getByText('Plate · 1', { exact: true })).toBeVisible()
})

test('auto online search fires once per query, and not offline', async ({ page, context }) => {
  await seedAtNoon(page)
  const queries: string[] = []
  await page.route('**/cgi/search.pl**', (route) => {
    queries.push(new URL(route.request().url()).searchParams.get('search_terms') ?? '')
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        count: 1,
        products: [
          {
            code: '4000000000021',
            product_name: 'Skyr Natur',
            nutriments: { 'energy-kcal_100g': 63, proteins_100g: 11, carbohydrates_100g: 4, fat_100g: 0.2 },
          },
        ],
      }),
    })
  })
  // Off by default: nothing is sent without a tap
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.locator('input[type=search]').fill('skyr')
  await page.waitForTimeout(900)
  expect(queries).toEqual([])
  await closeSheet(page)

  await switchOn(page, 'Search online automatically')
  await page.getByLabel('Log food at 18:00').click()
  await dlg.locator('input[type=search]').pressSequentially('skyr', { delay: 80 })
  await expect(dlg.getByRole('button', { name: /^Skyr Natur/ }).first()).toBeVisible()
  expect(queries).toEqual(['skyr']) // the timer restarted on every keystroke: one request
  await dlg.locator('input[type=search]').fill('toast') // local hit: no request
  await page.waitForTimeout(900)
  await dlg.locator('input[type=search]').fill('skyr') // same text again: no second request
  await page.waitForTimeout(900)
  expect(queries).toEqual(['skyr'])

  await context.setOffline(true)
  await dlg.locator('input[type=search]').fill('quark')
  await page.waitForTimeout(900)
  expect(queries).toEqual(['skyr'])
  await expect(dlg.getByRole('button', { name: 'Offline – your catalog only' })).toBeVisible()
  await context.setOffline(false)
})

test('online search: "Load more" appends the next page, a product on both pages shows once', async ({ page }) => {
  await seedAtNoon(page)
  const product = (code: string, name: string) => ({
    code,
    product_name: name,
    nutriments: { 'energy-kcal_100g': 100, proteins_100g: 5, carbohydrates_100g: 10, fat_100g: 3 },
  })
  const pages: string[] = []
  await page.route('**/cgi/search.pl**', (route) => {
    const n = new URL(route.request().url()).searchParams.get('page') ?? ''
    pages.push(n)
    const products =
      n === '1'
        ? [product('4000000000041', 'Pager One'), product('4000000000042', 'Pager Two')]
        : [product('4000000000042', 'Pager Two'), product('4000000000043', 'Pager Three')]
    // 30 results at 24 per page: a second page exists, no third
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 30, products }) })
  })
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.locator('input[type=search]').pressSequentially('pager')
  await dlg.getByRole('button', { name: 'Search “pager” online' }).click()
  await expect(dlg.getByRole('button', { name: /^Pager Two/ })).toHaveCount(1)
  await expect(dlg.getByRole('button', { name: /^Pager Three/ })).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Load more' }).click()
  await expect(dlg.getByRole('button', { name: /^Pager Three/ })).toHaveCount(1)
  for (const name of [/^Pager One/, /^Pager Two/]) await expect(dlg.getByRole('button', { name })).toHaveCount(1)
  await expect(dlg.getByRole('button', { name: 'Load more' })).toHaveCount(0) // last page
  expect(pages).toEqual(['1', '2'])
})

/** An Open Food Facts product as search.pl / the product API returns it. */
const offProduct = (code: string, name: string) => ({
  code,
  product_name: name,
  nutriments: { 'energy-kcal_100g': 100, proteins_100g: 5, carbohydrates_100g: 10, fat_100g: 3 },
})
/** A gate a route waits at until the test opens it. */
function gate() {
  let open = () => {}
  const passed = new Promise<void>((r) => {
    open = r
  })
  return { open, passed }
}

test('online search: a new query cancels the running one and its late answer is not shown; Enter on Favorites sends nothing', async ({ page }) => {
  await seedAtNoon(page)
  const queries: string[] = []
  const failed: string[] = []
  page.on('requestfailed', (r) => {
    if (r.url().includes('search.pl')) failed.push(new URL(r.url()).searchParams.get('search_terms') ?? '')
  })
  const old = gate()
  await page.route('**/cgi/search.pl**', async (route) => {
    const q = new URL(route.request().url()).searchParams.get('search_terms') ?? ''
    queries.push(q)
    if (q === 'grain') await old.passed
    const product = q === 'grain' ? offProduct('4000000000051', 'Late Grain') : offProduct('4000000000052', 'Fresh Grainbar')
    // The app may have cancelled the request meanwhile
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 1, products: [product] }) }).catch(() => {})
  })
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  const field = dlg.locator('input[type=search]')
  await field.pressSequentially('grain')
  await field.press('Enter')
  await expect.poll(() => queries).toEqual(['grain'])
  await field.pressSequentially('bar')
  await field.press('Enter')
  await expect(dlg.getByRole('button', { name: /^Fresh Grainbar/ })).toBeVisible()
  old.open() // the old answer arrives late
  await page.waitForTimeout(600)
  await expect(dlg.getByRole('button', { name: /^Fresh Grainbar/ })).toBeVisible()
  await expect(dlg.getByRole('button', { name: /^Late Grain/ })).toHaveCount(0)
  await expect.poll(() => failed).toEqual(['grain']) // cancelled, not just ignored
  expect(queries).toEqual(['grain', 'grainbar'])

  // Favorites: Enter stays in the own list
  await dlg.getByRole('radio', { name: 'Favorites' }).click()
  await field.pressSequentially('s')
  await field.press('Enter')
  await page.waitForTimeout(600)
  expect(queries).toEqual(['grain', 'grainbar'])
})

test('online search: while Open Food Facts is busy the logger says it tries again', async ({ page }) => {
  await seedAtNoon(page)
  const retry = gate()
  let calls = 0
  await page.route('**/cgi/search.pl**', async (route) => {
    calls++
    if (calls === 1) return route.fulfill({ status: 503, body: '' })
    await retry.passed
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 1, products: [offProduct('4000000000053', 'Busy Bar')] }) })
  })
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.locator('input[type=search]').pressSequentially('busybar')
  await dlg.getByRole('button', { name: 'Search “busybar” online' }).click()
  await expect(dlg.getByText('Open Food Facts is busy – trying again …')).toBeVisible()
  retry.open()
  await expect(dlg.getByRole('button', { name: /^Busy Bar/ })).toBeVisible()
  await expect(dlg.getByText('Open Food Facts is busy – trying again …')).toHaveCount(0)
  expect(calls).toBe(2)
})

test('barcode: a late answer after leaving the scan page or closing the logger does nothing', async ({ page }) => {
  await seedAtNoon(page)
  const gates = [gate(), gate()]
  let n = 0
  await page.route('**/api/v2/product/**', async (route) => {
    const g = gates[n++]
    await g.passed
    const code = route
      .request()
      .url()
      .match(/product\/(\d+)/)![1]
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 1, product: offProduct(code, 'Late Yoghurt') }) }).catch(() => {})
  })
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Scan barcode' }).click()
  await scanBarcode(dlg, '4000000000061')
  await expect(dlg.getByText('Searching 4000000000061 …')).toBeVisible()
  await dlg.getByRole('button', { name: 'Back to search' }).click()
  gates[0].open()
  await page.waitForTimeout(600)
  await expect(dlg.getByRole('heading', { name: /Late Yoghurt/ })).toHaveCount(0)
  await expect(dlg.locator('input[type=search]')).toBeVisible()
  // Back on the scan page: the scanner again, not the old lookup
  await dlg.getByRole('button', { name: 'Scan barcode' }).click()
  await expect(dlg.getByLabel('Barcode', { exact: true })).toBeVisible()

  await scanBarcode(dlg, '4000000000062')
  await expect(dlg.getByText('Searching 4000000000062 …')).toBeVisible()
  await closeSheet(page)
  await expect(dlg).toHaveCount(0)
  gates[1].open()
  await page.waitForTimeout(600)
  await page.getByLabel('Log food at 18:00').click()
  await expect(dlg.locator('input[type=search]')).toBeVisible()
  await expect(dlg.getByRole('heading', { name: /Late Yoghurt/ })).toHaveCount(0)
  await expect(dlg.getByText(/^Plate ·/)).toHaveCount(0)
})

test('fixed seed: the overview shows the expenditure and trend weight the engine computes', async ({ page }) => {
  await page.clock.setFixedTime(MIDWEEK)
  await seed(page, MIDWEEK)
  await tab(page, 'Overview')
  const trend = page.getByRole('button', { name: /^Trend weight/ })
  const tdee = page.getByRole('button', { name: /^Expenditure .*Last 7 days/ })
  // Values read from the app on this seed: a change in the trend or expenditure engine shows up here
  await expect(trend).toContainText('86.8 kg')
  await expect(tdee).toContainText('2,482 kcal')
})

test('a quick entry can be saved as a food', async ({ page }) => {
  await seedAtNoon(page)
  await page.getByLabel('Log food at 20:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Quick entry' }).click()
  await typeOnPad(dlg.getByLabel('Calories'), '420')
  await typeOnPad(dlg.getByLabel('Protein (g)'), '30')
  await dlg.getByRole('button', { name: /^Log · 20:00$/ }).click()
  await page
    .locator('[data-hour="20"]')
    .getByRole('button', { name: /^Edit Quick Add/ })
    .click()
  // "Times" scales the whole entry (a quick entry's answer to a food's amount), and Save keeps it.
  const sheet = page.getByRole('dialog', { name: 'Entry' })
  await typeOnPad(sheet.getByLabel('Times'), '2')
  await expect(sheet.getByLabel('Calories')).toHaveValue('840')
  await expect(sheet.getByLabel('Protein (g)')).toHaveValue('60')
  await sheet.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('[data-hour="20"]').getByText('840 kcal')).toBeVisible()
  await page
    .locator('[data-hour="20"]')
    .getByRole('button', { name: /^Edit Quick Add/ })
    .click()
  await page.getByRole('dialog', { name: 'Entry' }).getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('dialog', { name: 'More actions' }).getByRole('button', { name: 'Save as a food' }).click()
  const editor = page.getByRole('dialog', { name: 'Log food' })
  await expect(editor.getByRole('heading', { name: 'New food' })).toBeVisible()
  // No weight: the entry's values with one unit "serving = 100 g"
  await expect(editor.getByLabel('kcal', { exact: true })).toHaveValue('840')
  await expect(editor.getByLabel('Protein', { exact: true })).toHaveValue('60')
  await editor.getByRole('textbox', { name: /^Name/ }).fill('Shake')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.getByRole('heading', { name: /Shake/ })).toBeVisible() // its page, ready to log
})

test('no CSP violations on start', async ({ page }) => {
  // The production build carries the Content-Security-Policy as a meta tag (vite.config.ts).
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] }
    w.__csp = []
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  await page.route('**/cgi/search.pl**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        count: 1,
        products: [
          { code: '4000000000031', product_name: 'CSP Bread', nutriments: { 'energy-kcal_100g': 250, proteins_100g: 8, carbohydrates_100g: 45, fat_100g: 3 } },
        ],
      }),
    }),
  )
  await seed(page)
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'self' https:\/\/world\.openfoodfacts\.org https:\/\/openrouter\.ai https:\/\/api\.openai\.com/,
  )
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /object-src 'none'; base-uri 'self'; form-action 'self'/)
  await tab(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
  await tab(page, 'Journal')
  await plusButton(page).click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.locator('input[type=search]').fill('csp bread')
  await dlg.getByRole('button', { name: 'Search “csp bread” online' }).click()
  await expect(dlg.getByRole('button', { name: /^CSP Bread/ }).first()).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([])
})

test('overview layout: sections and cards can be moved, hidden, undone and reset', async ({ page }) => {
  await seed(page)
  await tab(page, 'Overview')
  const sections = () => page.locator('main [data-overview-section]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  await expect.poll(sections).toEqual(['Week', 'Trends', 'Consistency', 'Nutrients', 'Body'])
  await page.getByRole('button', { name: 'Customize overview' }).click()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()

  // Nutrients to the top: a tap on the handle offers "Move up"
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Move Nutrients' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Move up' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.getByRole('switch', { name: 'Show Body' }).click()
  await expect(page.getByRole('switch', { name: 'Show Body' })).toHaveAttribute('aria-checked', 'false')

  // Cards of a section: hide Sugars, undo, hide again
  await page.getByRole('button', { name: /^Nutrients \d/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Nutrients' })
  await sheet.getByRole('switch', { name: 'Show Sugars' }).click()
  await expect(sheet.getByRole('switch', { name: 'Show Sugars' })).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(sheet.getByRole('switch', { name: 'Show Sugars' })).toHaveAttribute('aria-checked', 'true')
  await sheet.getByRole('switch', { name: 'Show Sugars' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Nutrients 4 of 5 cards/ })).toBeVisible()

  await tab(page, 'Overview')
  await expect.poll(sections).toEqual(['Nutrients', 'Week', 'Trends', 'Consistency'])
  const nutrients = page.getByRole('region', { name: 'Nutrients', exact: true })
  await expect(nutrients.getByRole('button', { name: /^Protein/ })).toBeVisible()
  await expect(nutrients.getByRole('button', { name: /^Sugars/ })).toHaveCount(0)

  // Reset brings the default back
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Overview Sections/ }).click()
  await page.getByRole('button', { name: 'Reset to defaults' }).click()
  await tab(page, 'Overview')
  await expect.poll(sections).toEqual(['Week', 'Trends', 'Consistency', 'Nutrients', 'Body'])

  // Dragging the handle (mouse): Week one row down
  await page.getByRole('button', { name: 'Customize overview' }).click()
  const box = (await page.getByRole('button', { name: 'Move Week' }).boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(x, y + i * 8)
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tab(page, 'Overview')
  await expect.poll(sections).toEqual(['Trends', 'Week', 'Consistency', 'Nutrients', 'Body'])
})

test('a shared food file adds what is missing and leaves your own entries alone', async ({ page }) => {
  await seedAtNoon(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Foods & recipes/i }).click()
  const pack = {
    kind: 'openmacro-foods',
    version: 1,
    foods: [{ id: 'shared-honey', name: 'Shared honey', per100g: { calories: 320, protein: 0, carbs: 80, fat: 0 } }],
  }
  const send = () =>
    page.getByLabel('Import from file').setInputFiles({ name: 'foods.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) })
  await send()
  await expect(page.getByText('1 food added')).toBeVisible()
  await expect(page.getByText('Shared honey')).toBeVisible()
  pack.foods[0].name = 'Renamed by someone else'
  await send()
  await expect(page.getByText(/Nothing new/)).toBeVisible()
  await expect(page.getByText('Shared honey')).toBeVisible()
  await expect(page.getByText('Renamed by someone else')).toHaveCount(0)
})

test('a day note is saved without leaving the field: swiping to another day, sending the app to the background', async ({ page }) => {
  await seedAtNoon(page)
  await tab(page, 'Journal')
  const notes = async () => (await readState(page))!.state.days as Record<string, { note?: string }>
  await page.getByRole('button', { name: 'Note', exact: true }).click()
  await page.getByLabel('Note for this day').fill('sick')
  // Start beside the hour rows' entries: they have their own swipe.
  await swipe(page, { x: 130, y: (await page.getByLabel('Note for this day').boundingBox())!.y + 100 }, 220)
  await expect(page.locator('h1')).toHaveText('Yesterday')
  await expect.poll(async () => (await notes())[localIso(0, MIDWEEK)]?.note).toBe('sick')

  await page.getByRole('button', { name: 'Note', exact: true }).click()
  await page.getByLabel('Note for this day').fill('travelling')
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(async () => (await notes())[localIso(-1, MIDWEEK)]?.note).toBe('travelling')
})
