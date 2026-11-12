import { fileURLToPath } from 'node:url'
import type { Page, Route } from '@playwright/test'
import { back, closeSheet, expect, plusButton, seed, tab, test } from './fixtures'

/**
 * Optional AI module. Every request to a provider is answered by page.route — no test calls a real provider.
 */
const KEY = 'sk-or-v1-test-123456'

/** Answers chat/completions with this JSON as the model's content (or a status with an error body). */
function answer(json: unknown, status = 200) {
  return (route: Route) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(
        status === 200
          ? { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(json) } }] }
          : { error: { code: status, message: 'error' } },
      ),
    })
}

/** More → AI assistant, switched on, with a saved key. */
async function enableAi(page: Page, { key = true }: { key?: boolean } = {}) {
  await tab(page, 'More')
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await page.getByRole('switch', { name: 'AI assistant' }).click()
  if (key) {
    await page.getByLabel('API key').fill(KEY)
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByTestId('ai-key-mask')).toHaveText('Saved key: sk-…3456')
  }
}

test('AI is invisible by default', async ({ page }) => {
  let requests = 0
  await page.route('**/chat/completions', (r) => {
    requests++
    return r.abort()
  })
  await seed(page)
  const aiWords = /\bAI\b|Describe|What fits|Photograph/
  await expect(page.locator('main')).not.toContainText(aiWords)
  await plusButton(page).click()
  await expect(page.getByRole('dialog')).not.toContainText(aiWords)
  await expect(page.getByRole('dialog').getByRole('button', { name: /Describe/ })).toHaveCount(0)
  await closeSheet(page)
  await tab(page, 'Overview')
  await expect(page.locator('main')).not.toContainText(aiWords)
  await tab(page, 'More')
  // The one place: More → AI assistant, off
  await expect(page.getByRole('button', { name: /^AI assistant/ })).toContainText('Off')
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await expect(page.getByRole('switch', { name: 'AI assistant' })).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByLabel('API key')).toHaveCount(0)
  // Switched on without a key: entry points stay invisible
  await page.getByRole('switch', { name: 'AI assistant' }).click()
  await back(page)
  await tab(page, 'Journal')
  await plusButton(page).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: /Describe/ })).toHaveCount(0)
  expect(requests).toBe(0)
})

test('key test: ok and 401; the key never shows in clear text after saving', async ({ page }) => {
  await seed(page)
  const bodies: Record<string, unknown>[] = []
  let status = 200
  await page.route('**/chat/completions', (route) => {
    bodies.push(route.request().postDataJSON())
    expect(route.request().headers().authorization).toBe(`Bearer ${KEY}`)
    return answer({ ok: true }, status)(route)
  })
  await enableAi(page)
  await expect(page.getByLabel('API key')).toHaveValue('')
  expect(await page.content()).not.toContain(KEY)
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(bodies[0]).toMatchObject({ model: 'anthropic/claude-opus-5.5', response_format: { type: 'json_schema' } })
  status = 401
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('The provider rejected the key. Check it under More → AI assistant.')
  // "Cheap" sends the other model
  status = 200
  await page.getByRole('radio', { name: 'Cheap' }).click()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(bodies.at(-1)).toMatchObject({ model: 'anthropic/claude-haiku-5.5' })
  // Delete asks first
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog', { name: 'Delete the API key?' }).getByRole('button', { name: 'Delete key' }).click()
  await expect(page.getByTestId('ai-key-mask')).toHaveCount(0)
})

test('provider switch: OpenAI and own address change the request URL', async ({ page }) => {
  await seed(page)
  const urls: string[] = []
  await page.route('**/chat/completions', (route) => {
    urls.push(route.request().url())
    return answer({ ok: true })(route)
  })
  await enableAi(page)
  await page.getByRole('radio', { name: 'OpenAI' }).click()
  await expect(page.getByText('Required for this provider.')).toBeVisible()
  await page.getByLabel('Model ID').fill('gpt-test')
  await page.getByLabel('Model ID').press('Enter')
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  // Own address: here the app's own origin (the web build's CSP allows only it besides the two providers)
  const own = new URL('ollama/v1', page.url()).href
  await page.getByRole('radio', { name: 'Own address' }).click()
  await expect(page.getByText('This web version can only reach OpenRouter and OpenAI.', { exact: false })).toBeVisible()
  await page.getByLabel('API address').fill(own)
  await page.getByLabel('API address').press('Enter')
  await page.getByLabel('Model ID').fill('llava')
  await page.getByLabel('Model ID').press('Enter')
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(urls).toEqual(['https://api.openai.com/v1/chat/completions', `${own}/chat/completions`])
})

test('consent: "What leaves this device" can be read and agreed to', async ({ page }) => {
  await seed(page)
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  const sheet = page.getByRole('dialog', { name: 'What leaves this device' })
  await expect(sheet).toContainText('Your history, weight and goals stay here.')
  await sheet.getByRole('button', { name: 'Not now' }).click()
  await expect(sheet).toHaveCount(0)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await page.getByRole('dialog', { name: 'What leaves this device' }).getByRole('button', { name: 'Agree and continue' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

const LABEL_IMAGE = fileURLToPath(new URL('./fixtures/label.png', import.meta.url))

const label = (over: Record<string, unknown> = {}) => ({
  name: 'Skyr Natur',
  brand: 'Hof',
  basis: 'per100g',
  kcal: 63,
  kj: 266,
  protein: 11,
  carbs: 4,
  sugar: 4,
  fat: 0.2,
  saturatedFat: 0.1,
  fiber: null,
  salt: 0.1,
  servingSize: { amount: 150, unit: 'g' },
  uncertain: ['protein'],
  ...over,
})

/** Logger → scan an unknown barcode (Open Food Facts answers "not found"). */
async function unknownBarcode(page: Page, code: string) {
  await page.route('**/api/v2/product/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 0 }) }))
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Scan barcode' }).click()
  await dlg.getByLabel('Barcode', { exact: true }).fill(code)
  await dlg.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(dlg.getByText(`No product found for ${code}.`)).toBeVisible()
  return dlg
}

async function photographTable(page: Page) {
  const sheet = page.getByRole('dialog', { name: 'Photograph the label' })
  const chooser = page.waitForEvent('filechooser')
  await sheet.getByRole('button', { name: 'Take photo' }).first().click()
  await (await chooser).setFiles(LABEL_IMAGE)
  await expect(sheet.getByRole('img', { name: 'Nutrition table' })).toBeVisible()
  return sheet
}

test('label photo: unknown barcode to saved food', async ({ page, context }) => {
  await seed(page)
  const sent: Record<string, unknown>[] = []
  await page.route('**/chat/completions', (route) => {
    sent.push(route.request().postDataJSON())
    return answer(label())(route)
  })
  await enableAi(page)
  const dlg = await unknownBarcode(page, '4000000000041')
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  const sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  // Consent once before the first request
  await page.getByRole('dialog', { name: 'What leaves this device' }).getByRole('button', { name: 'Agree and continue' }).click()
  await expect(dlg.getByRole('heading', { name: 'New food' })).toBeVisible()
  // One image as a JPEG data URL, the fixed prompt, the label schema
  const content = (sent[0].messages as { content: { type: string; image_url?: { url: string } }[] }[])[1].content
  expect(content[0].image_url?.url).toMatch(/^data:image\/jpeg;base64,/)
  expect(sent[0]).toMatchObject({ response_format: { json_schema: { name: 'nutrition_label' } } })
  // Filled in, with the hint and "Check this value" at the unsure field
  await expect(dlg.getByText('Read from your photo. Compare with the label before saving.')).toBeVisible()
  await expect(dlg.getByRole('textbox', { name: /^Name/ })).toHaveValue('Skyr Natur')
  await expect(dlg.getByLabel('Protein', { exact: true })).toHaveValue('11')
  await expect(dlg.getByLabel('Protein', { exact: true })).toHaveAccessibleDescription('Check this value')
  await expect(dlg.getByPlaceholder('Barcode (optional)')).toHaveValue('4000000000041')
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg.getByRole('heading', { name: /Skyr Natur/ })).toBeVisible()

  // The same barcode again, offline: found in the own catalog
  await closeSheet(page)
  await context.setOffline(true)
  await page.getByLabel('Log food at 18:00').click()
  await dlg.getByRole('button', { name: 'Scan barcode' }).click()
  await dlg.getByLabel('Barcode', { exact: true }).fill('4000000000041')
  await dlg.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(dlg.getByRole('heading', { name: /Skyr Natur/ })).toBeVisible()
  await context.setOffline(false)
  expect(sent).toHaveLength(1)
})

test('label photo: implausible values are named; no table found', async ({ page }) => {
  await seed(page)
  let reply: unknown = label({ kcal: 780, protein: 60, carbs: 0, fat: 60, uncertain: [] })
  await page.route('**/chat/completions', (route) => answer(reply)(route))
  await enableAi(page)
  const dlg = await unknownBarcode(page, '4000000000051')
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  let sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  await page.getByRole('dialog', { name: 'What leaves this device' }).getByRole('button', { name: 'Agree and continue' }).click()
  await expect(dlg.getByText('Protein, carbs and fat add up to more than 100 g.')).toBeVisible()
  await expect(dlg.getByLabel('Fat', { exact: true })).toHaveAccessibleDescription('Check this value')

  // From the editor of a new food: a photo without a table
  reply = label({ kcal: null, kj: null, protein: null, carbs: null, fat: null, sugar: null, name: null })
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click() // consent was given: no second question
  await expect(sheet.getByRole('alert')).toHaveText('No nutrition table found in the photo.')
  await expect(sheet.getByRole('button', { name: 'Retake' }).last()).toBeVisible()
  await sheet.getByRole('button', { name: 'Fill in by hand' }).click()
  await expect(dlg.getByRole('heading', { name: 'New food' })).toBeVisible()
  await expect(dlg.getByText('Read from your photo.', { exact: false })).toHaveCount(0)
})

test('label photo: without AI there is no photo button', async ({ page }) => {
  await seed(page)
  const dlg = await unknownBarcode(page, '4000000000061')
  await expect(dlg.getByRole('button', { name: 'Photograph the nutrition table' })).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Create as a food' }).click()
  await expect(dlg.getByRole('button', { name: 'Photograph the nutrition table' })).toHaveCount(0)
})
