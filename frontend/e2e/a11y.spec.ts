import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { back, closeSheet, expect, foodMenu, MIDWEEK, quickAction, seedAtNoon, tab, test, typeOnPad } from './fixtures'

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
  await seedAtNoon(page)
  await audit(page, 'food log')
  await tab(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
  await audit(page, 'dashboard')
  await tab(page, 'Plan')
  await audit(page, 'strategy')
  await tab(page, 'More')
  await audit(page, 'more')
  await page.getByRole('button', { name: /^Overview Sections/ }).click()
  await audit(page, 'overview settings')
  await back(page)
  await page.getByRole('button', { name: /^Foods & Recipes/ }).click()
  await audit(page, 'food manager')
})

test('food drawer and detail page have no axe violations', async ({ page }) => {
  await seedAtNoon(page)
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
  await seedAtNoon(page)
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
  await seedAtNoon(page)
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
    await seedAtNoon(page)
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark')
    await audit(page, 'food log (light)')
    await tab(page, 'Overview')
    await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
    await audit(page, 'dashboard (light)')
    await tab(page, 'Plan')
    await audit(page, 'strategy (light)')
  })

  test('appearance can be fixed to dark', async ({ page }) => {
    await seedAtNoon(page)
    await tab(page, 'More')
    await page.getByRole('button', { name: /^Appearance/ }).click()
    const bodyBg = () => page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor)
    const light = await bodyBg()
    await page.getByRole('radio', { name: 'Dark', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    // The page background is the dark theme's `--color-bg` token (resolved by the browser), not the light one
    const token = await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.style.backgroundColor = 'var(--color-bg)'
      document.body.append(probe)
      const c = getComputedStyle(probe).backgroundColor
      probe.remove()
      return c
    })
    await expect.poll(bodyBg).toBe(token)
    expect(token).not.toBe(light)
  })
})

/**
 * Targets and names: every visible control is at least 44 × 44 px (its own box, or 44 with the
 * `hit-44` utility) and has an accessible name. Only links inside running text are exempt.
 * Controls behind an open sheet (inert / aria-hidden) are checked in their own state.
 */
const CONTROLS = 'button, a[href], select, input:not([type=hidden]), [role=radio], [role=switch], [role=tab]'

async function scanControls(page: Page) {
  return page.evaluate((sel) => {
    const show = (el: Element) => {
      const id = el.id ? `#${el.id}` : ''
      const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 40)
      return `${el.tagName.toLowerCase()}${id} "${label}"`
    }
    const textOf = (el: Element | null): string => (el ? (el.textContent ?? '').trim() : '')
    const nameOf = (el: Element): string => {
      const aria = el.getAttribute('aria-label')?.trim()
      if (aria) return aria
      const by = el.getAttribute('aria-labelledby')
      if (by) {
        const t = by
          .split(/\s+/)
          .map((i) => textOf(document.getElementById(i)))
          .join(' ')
          .trim()
        if (t) return t
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
        const labels = el.labels
          ? [...el.labels]
              .map((l) => textOf(l))
              .join(' ')
              .trim()
          : ''
        if (labels) return labels
        if (el instanceof HTMLInputElement && ['button', 'submit', 'reset'].includes(el.type)) return el.value
        return el.getAttribute('title') ?? ''
      }
      const own = textOf(el)
      if (own) return own
      const alt = [...el.querySelectorAll('img[alt]')]
        .map((i) => i.getAttribute('alt'))
        .join(' ')
        .trim()
      return alt || (el.getAttribute('title') ?? '')
    }
    const small: string[] = []
    const unnamed: string[] = []
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('[inert], [aria-hidden="true"]')) continue
      if (!(el as HTMLElement).checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      // Links in running text are exempt from the size rule.
      const inText = el.tagName === 'A' && !!el.closest('p')
      const hit = el.classList.contains('hit-44') ? 44 : 0
      const w = Math.max(r.width, hit)
      const h = Math.max(r.height, hit)
      if (!inText && (w < 43.5 || h < 43.5)) small.push(`${show(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      if (!nameOf(el)) unnamed.push(show(el))
    }
    return { small, unnamed }
  }, CONTROLS)
}

test.describe('targets and names', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  function collector(page: Page) {
    const found: string[] = []
    return {
      async check(state: string) {
        await page.waitForTimeout(350)
        const { small, unnamed } = await scanControls(page)
        for (const s of small) found.push(`[${state}] small: ${s}`)
        for (const u of unnamed) found.push(`[${state}] unnamed: ${u}`)
      },
      done() {
        expect(found, found.join('\n')).toEqual([])
      },
    }
  }

  test('food log, logger, entry and weight sheets', async ({ page }) => {
    const c = collector(page)
    await seedAtNoon(page)
    await c.check('food log with entries')
    // Logger: search, result, detail, plate, quick entry, scan, "When?"
    await page.getByLabel('Log food at 18:00').click()
    const dlg = page.getByRole('dialog', { name: 'Log food' })
    await c.check('logger search')
    await dlg.locator('input[type=search]').fill('toast')
    await c.check('logger result')
    await dlg
      .getByRole('button', { name: /^Toast/ })
      .first()
      .click()
    await expect(dlg.getByText('Today after logging', { exact: true })).toBeVisible()
    await c.check('food detail')
    await dlg.getByRole('button', { name: /^Back/ }).first().click()
    await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
    await dlg.getByRole('button', { name: /^Plate · 1/ }).click()
    await c.check('plate')
    await dlg.getByRole('button', { name: /^Back/ }).first().click()
    await dlg.getByRole('button', { name: 'Quick entry' }).click()
    await c.check('quick entry')
    await dlg.getByRole('button', { name: /^Back/ }).first().click()
    await dlg.getByRole('button', { name: 'Scan barcode' }).click()
    await expect(dlg.getByLabel('Barcode', { exact: true })).toBeVisible()
    await c.check('scan')
    await dlg.getByRole('button', { name: /^Back/ }).first().click()
    await dlg.getByRole('button', { name: /^When:/ }).click()
    await expect(page.getByRole('dialog', { name: 'When?' })).toBeVisible()
    await c.check('when')
    await page.keyboard.press('Escape')
    await page.reload()
    await expect(page.locator('nav')).toBeVisible()
    // Edit entry and "Where to?"
    await page.locator('[data-hour="12"]').getByRole('button', { name: 'Edit Toast' }).click()
    await c.check('edit entry')
    await foodMenu(page, 'Copy to …')
    await expect(page.getByRole('dialog', { name: 'Where to?' })).toBeVisible()
    await c.check('where to')
    await page.reload()
    await expect(page.locator('nav')).toBeVisible()
    await quickAction(page, 'Weight')
    await expect(page.getByRole('dialog', { name: 'Weight' })).toBeVisible()
    await c.check('weight')
    c.done()
  })

  test('meal page, food and recipe editors, unit and nutrition panels, recipe page', async ({ page }) => {
    const c = collector(page)
    await seedAtNoon(page)
    await page.getByLabel('Log food at 18:00').click()
    const dlg = page.getByRole('dialog', { name: 'Log food' })
    const search = dlg.locator('input[type=search]')
    // A saved meal (from the plate) and its page
    await search.pressSequentially('toast')
    await dlg.getByRole('button', { name: 'Add Toast to plate' }).click()
    await search.clear()
    await search.pressSequentially('haferflocken')
    await dlg.getByRole('button', { name: /^Add Haferflocken.* to plate/ }).click()
    await dlg.getByRole('button', { name: /^Plate · 2/ }).click()
    await dlg.getByRole('button', { name: 'Save as meal' }).click()
    await dlg.getByRole('button', { name: 'Save', exact: true }).click()
    // …and a recipe from the same plate
    await dlg.getByRole('button', { name: 'Save as recipe' }).click()
    await expect(dlg.getByRole('heading', { name: 'Create Recipe' })).toBeVisible()
    await c.check('recipe editor')
    await dlg.getByPlaceholder('Enter recipe name').pressSequentially('Toast Bowl')
    await dlg.getByRole('button', { name: 'Create Recipe' }).click()
    await expect(dlg.getByText('Ingredients', { exact: true })).toBeVisible()
    await c.check('recipe page')
    await dlg.getByRole('button', { name: 'Back to search' }).click()
    await search.clear()
    await search.pressSequentially('dinner')
    await dlg.getByRole('button', { name: /^Dinner/ }).click()
    await expect(dlg.getByRole('heading', { name: 'Dinner', exact: true })).toBeVisible()
    await c.check('meal page')
    await dlg.getByRole('button', { name: 'Edit foods' }).click()
    await dlg.getByRole('button', { name: 'Rename' }).click()
    await c.check('meal page editing')
    await dlg.getByRole('button', { name: 'Back to search' }).click()
    // Own unit and nutrition panels on a food page
    await search.clear()
    await search.pressSequentially('toast')
    await dlg
      .getByRole('button', { name: /^Toast/ })
      .first()
      .click()
    await foodMenu(page, 'Add Unit')
    await dlg.getByLabel('Unit name').pressSequentially('slice')
    await typeOnPad(dlg.getByLabel('Grams per unit'), '30')
    await dlg.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(dlg.getByRole('button', { name: 'Remove unit slice' })).toBeVisible()
    await c.check('add unit')
    await dlg.getByRole('button', { name: 'Done' }).click()
    await foodMenu(page, 'Edit Nutrition')
    await c.check('edit nutrition')
    await typeOnPad(dlg.getByRole('region', { name: 'Edit nutrition' }).getByLabel('kcal', { exact: true }), '250')
    await dlg.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(dlg.getByTestId('edited-note')).toBeVisible()
    await c.check('edited food')
    await dlg.getByRole('button', { name: 'Back to search' }).click()
    await dlg.getByRole('button', { name: 'New food' }).click()
    await dlg.getByRole('button', { name: 'Brand, barcode and units' }).click()
    await c.check('food editor')
    c.done()
  })

  test('overview, detail page, plan and its sheets, more', async ({ page }) => {
    const c = collector(page)
    await seedAtNoon(page)
    await tab(page, 'Overview')
    await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
    await c.check('overview')
    await page
      .getByRole('button', { name: /^Expenditure/ })
      .first()
      .click()
    await expect(page.getByRole('heading', { name: 'Expenditure', exact: true })).toBeVisible()
    await c.check('detail page')
    await page.goBack()
    await tab(page, 'Plan')
    await c.check('plan')
    await page.getByRole('button', { name: 'Start check-in' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await c.check('check-in')
    await closeSheet(page)
    await page.getByRole('button', { name: 'Change goal' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await c.check('goal')
    await closeSheet(page)
    await page.getByRole('button', { name: 'Adjust', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await c.check('program')
    await closeSheet(page)
    await tab(page, 'More')
    await c.check('more')
    await page.getByRole('button', { name: /^Appearance/ }).click()
    await c.check('appearance')
    await back(page)
    await page.getByRole('button', { name: /^Overview Sections/ }).click()
    await c.check('overview settings')
    await page.getByRole('button', { name: /^Trends \d/ }).click()
    await expect(page.getByRole('dialog', { name: 'Trends' })).toBeVisible()
    await c.check('overview section sheet')
    await closeSheet(page)
    await back(page)
    await page.getByRole('button', { name: /^Algorithm/ }).click()
    await c.check('algorithm')
    await back(page)
    await page.getByRole('button', { name: /^AI assistant/ }).click()
    await page.getByRole('switch', { name: 'AI assistant' }).click()
    await c.check('ai settings')
    c.done()
  })

  test('nutrients, body, scale and habit details, both data managers, foods & recipes', async ({ page }) => {
    const c = collector(page)
    await seedAtNoon(page)
    await tab(page, 'Overview')
    await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'See all' }).first().click()
    await expect(page.getByRole('heading', { name: 'Nutrients', exact: true })).toBeVisible()
    await c.check('nutrients')
    await back(page)
    await page.getByRole('button', { name: /^Body Fat/ }).click()
    await expect(page.getByRole('heading', { name: 'Body', exact: true })).toBeVisible()
    await c.check('body')
    await back(page)
    await page.getByRole('button', { name: /^Scale Weight .*Last 7 entries/ }).click()
    await expect(page.locator('header h1')).toHaveText('Scale Weight')
    await c.check('scale detail')
    await page.getByRole('button', { name: /^Scale Weight.*Manage data/ }).click()
    await expect(page.getByRole('heading', { name: 'Scale Weight', exact: true })).toBeVisible()
    await c.check('weigh-ins manager')
    await back(page)
    await back(page)
    await page.getByRole('button', { name: /^Weigh-ins/ }).click()
    await expect(page.locator('header h1')).toHaveText('Weigh-In')
    await c.check('habit detail')
    await back(page)
    await page
      .getByRole('button', { name: /^Expenditure/ })
      .first()
      .click()
    await page.getByRole('button', { name: /^Nutrition Data/ }).click()
    await expect(page.getByRole('heading', { name: 'Nutrition Data', exact: true })).toBeVisible()
    await c.check('nutrition manager')
    await back(page)
    await back(page)
    await tab(page, 'More')
    await page.getByRole('button', { name: /^Foods & Recipes/ }).click()
    await expect(page.locator('header h1')).toHaveText('Foods & Recipes')
    await c.check('foods & recipes')
    c.done()
  })

  test('onboarding steps 0–4 and the empty food log', async ({ page }) => {
    const c = collector(page)
    await page.clock.setFixedTime(MIDWEEK)
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'openMacro', exact: true })).toBeVisible()
    await c.check('onboarding 0')
    await page.getByRole('button', { name: /^Start fresh/ }).click()
    await typeOnPad(page.getByLabel('Age', { exact: true }), '30')
    await typeOnPad(page.getByLabel('Height (cm)'), '180')
    await typeOnPad(page.getByLabel('Weight (kg)'), '80')
    await c.check('onboarding 1')
    const next = page.getByRole('button', { name: 'Next', exact: true })
    await next.click()
    await c.check('onboarding 2')
    await next.click()
    await page.getByRole('radio', { name: 'Lose' }).click()
    await c.check('onboarding 3')
    await next.click()
    await expect(page.getByTestId('onboarding-start')).toBeVisible()
    await c.check('onboarding 4')
    await page.getByRole('button', { name: /Let's go/ }).click()
    await expect(page.getByText('Nothing logged yet today')).toBeVisible()
    await c.check('empty food log')
    c.done()
  })
})
