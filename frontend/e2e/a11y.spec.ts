import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, seed, tab, test } from './fixtures'

/**
 * Automated accessibility checks (axe-core, WCAG 2.1 A/AA) on the main screens and the most used sheets.
 * A failure lists the rule, the element and how to fix it.
 */
async function audit(page: Page, name: string) {
  await page.waitForTimeout(350) // sheet / page transitions settle
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const report = violations
    .map(
      (v) =>
        `[${name}] ${v.id} (${v.impact}): ${v.help}\n  ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join('\n  ')}`,
    )
    .join('\n')
  expect(violations, report).toEqual([])
}

test('main screens have no axe violations', async ({ page }) => {
  await seed(page)
  await audit(page, 'food log')
  await tab(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
  await audit(page, 'dashboard')
  await tab(page, 'Plan')
  await audit(page, 'strategy')
  await tab(page, 'More')
  await audit(page, 'more')
  await page.getByRole('button', { name: /^Foods & Recipes/ }).click()
  await audit(page, 'food manager')
})

test('food drawer and detail page have no axe violations', async ({ page }) => {
  await seed(page)
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog')
  await audit(page, 'food drawer')
  await dlg.locator('input[type=search]').fill('toast')
  await dlg
    .getByRole('button', { name: /^Toast/ })
    .first()
    .click()
  await expect(dlg.getByText('Today after logging', { exact: true })).toBeVisible()
  await audit(page, 'food detail')
})

test('sheet focus: enters, stays, returns', async ({ page }) => {
  await seed(page)
  await tab(page, 'Plan')
  const opener = page.getByRole('button', { name: 'Change goal' })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('dialog')
  await expect(dlg).toBeVisible()
  const inDialog = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))
  await expect.poll(inDialog).toBe(true)
  // Tab and Shift+Tab never leave the sheet, also when wrapping around.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    expect(await inDialog(), `Tab ${i + 1}`).toBe(true)
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Shift+Tab')
    expect(await inDialog(), `Shift+Tab ${i + 1}`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dlg).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('detail screens have no axe violations', async ({ page }) => {
  await seed(page)
  await tab(page, 'Overview')
  await page
    .getByRole('button', { name: /^Expenditure/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
  await audit(page, 'expenditure')
  await page.goBack()
  await page
    .getByRole('button', { name: /^Trend weight/ })
    .first()
    .click()
  await audit(page, 'weight trend')
})

test.describe('light theme', () => {
  test.use({ colorScheme: 'light' })
  test('main screens have no axe violations in the light theme', async ({ page }) => {
    await seed(page)
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark')
    await audit(page, 'food log (light)')
    await tab(page, 'Overview')
    await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
    await audit(page, 'dashboard (light)')
    await tab(page, 'Plan')
    await audit(page, 'strategy (light)')
  })

  test('appearance can be fixed to dark', async ({ page }) => {
    await seed(page)
    await tab(page, 'More')
    await page.getByRole('button', { name: /^Appearance/ }).click()
    await page.getByRole('radio', { name: 'Dark', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(21, 19, 18)')
  })
})
