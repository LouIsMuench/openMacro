import { expect, seed, tab, test } from './fixtures'

/**
 * Screenshot comparisons of the core screens, so layout regressions show up in review.
 * Date and data are fixed. Baselines depend on fonts/rendering, so they are created and checked in the
 * same container as CI (mcr.microsoft.com/playwright:v1.64.1-noble). After an intended UI change:
 *
 *   npm run build && npx playwright test visual --update-snapshots
 */

const NOW = new Date('2026-11-05T12:00:00Z')
const shot = { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 } as const

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW)
  await seed(page, NOW)
})

test('food log', async ({ page }) => {
  await expect(page.locator('[data-hour="12"]').getByText('Toast')).toBeVisible()
  await expect(page).toHaveScreenshot('food-log.png', shot)
})

test('dashboard', async ({ page }) => {
  await tab(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
  await expect(page).toHaveScreenshot('dashboard.png', shot)
})

test('food detail', async ({ page }) => {
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click()
  await expect(dlg.getByText('Today after logging', { exact: true })).toBeVisible()
  // The numpad opens with the page a moment later (sooner or later under load): close it so the picture is the page.
  const numpad = page.getByTestId('numpad')
  await numpad.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(numpad).toHaveCount(0)
  await expect(page).toHaveScreenshot('food-detail.png', shot)
})

test('expenditure', async ({ page }) => {
  await tab(page, 'Overview')
  await page
    .getByRole('button', { name: /^Expenditure/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  await expect(page).toHaveScreenshot('expenditure.png', shot)
})
