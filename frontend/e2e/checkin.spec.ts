import type { Page } from '@playwright/test'
import { expect, MIDWEEK, readState, seed, tab, test } from './fixtures'

interface Stored {
  settings: { program?: unknown; proteinGPerKg: number; fatCalorieShare: number; manualTargets?: unknown }
  targets: { kcal: number; proteinG: number; fatG: number; carbsG: number; setOn: string } | null
}
const stored = async (page: Page) => (await readState(page))!.state as unknown as Stored

/**
 * With the clock at noon of {@link MIDWEEK}: a first check-in sets targets (so "Keep current targets" is offered), then
 * the program sheet opens with a high day and more protein and hands that draft to the check-in.
 */
async function draftProgram(page: Page) {
  await page.clock.setFixedTime(MIDWEEK)
  await seed(page, MIDWEEK)
  await tab(page, 'Plan')
  await page.getByRole('button', { name: 'Start check-in' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Check-In History' })).toBeVisible()
  await page.waitForTimeout(400) // the store saves 300 ms after the last change
  const before = await stored(page)
  const shown = await page.getByTestId('daily-targets').locator('dd').allInnerTexts()

  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  const program = page.getByRole('dialog', { name: 'Program' })
  await program.getByRole('region', { name: 'Calorie distribution' }).getByRole('button', { name: 'Sat' }).click()
  const protein = program.getByRole('slider', { name: /^Protein/ })
  await protein.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await program.getByRole('button', { name: 'Apply and review check-in' }).click()
  const checkIn = page.getByRole('dialog', { name: 'Check-in' })
  await expect(checkIn.getByTestId('program-bars')).toBeVisible() // the preview shows the new program
  return { before, shown, checkIn }
}

test('check-in: "Keep current targets" discards the program draft', async ({ page }) => {
  const { before, shown, checkIn } = await draftProgram(page)
  await checkIn.getByRole('button', { name: 'Keep current targets' }).click()
  await expect(page.getByRole('status')).toContainText('Targets unchanged until the next check-in')
  await page.waitForTimeout(400)

  const after = await stored(page)
  expect(after.settings.program).toBeUndefined()
  expect(after.settings.proteinGPerKg).toBe(before.settings.proteinGPerKg)
  expect(after.settings.fatCalorieShare).toBe(before.settings.fatCalorieShare)
  expect(after.settings.manualTargets).toBeUndefined()
  expect(after.targets).toEqual(before.targets)
  // The plan still shows the old targets, one line, no weekday bars
  await expect(page.getByTestId('daily-targets').locator('dd')).toHaveText(shown)
  await expect(page.getByTestId('daily-targets').getByTestId('program-bars')).toHaveCount(0)

  // The draft is gone: the program sheet opens on the stored settings again
  await page.getByRole('button', { name: 'Adjust', exact: true }).click()
  await expect(
    page.getByRole('dialog', { name: 'Program' }).getByRole('region', { name: 'Calorie distribution' }).getByRole('button', { name: 'Sat' }),
  ).toHaveAttribute('aria-pressed', 'false')
})

test('check-in: "Apply" stores the program draft together with the check-in', async ({ page }) => {
  const { before, checkIn } = await draftProgram(page)
  await checkIn.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect.poll(async () => (await stored(page)).settings.program).toEqual({ highDays: [5], extraKcal: 300 })
  expect((await stored(page)).settings.proteinGPerKg).toBeCloseTo(before.settings.proteinGPerKg + 0.2, 5)
  await expect(page.getByTestId('daily-targets').getByTestId('program-bars')).toBeVisible()
})
