import { fileURLToPath } from 'node:url'
import type { Page, Route } from '@playwright/test'
import { back, closeSheet, expect, MIDWEEK, plusButton, readState, seedAtNoon, syntheticState, tab, test, writeState } from './fixtures'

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

/** The provider's model list (OpenRouter shape: input modalities per model). */
const MODEL_LIST = {
  data: [
    { id: 'anthropic/claude-haiku-5.5', name: 'Haiku Five', architecture: { input_modalities: ['text', 'image'] } },
    { id: 'vendor/voice-one', name: 'Voice One', architecture: { input_modalities: ['text', 'audio'] } },
    { id: 'vendor/text-only', name: 'Text Only', architecture: { input_modalities: ['text'] } },
  ],
}

test.beforeEach(async ({ page }) => {
  await page.route('**/models', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MODEL_LIST) }))
})

/** "What leaves this device": agree and continue. */
const consent = (page: Page) => page.getByRole('dialog', { name: 'What leaves this device' }).getByRole('button', { name: 'Agree and continue' }).click()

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
  await seedAtNoon(page)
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
  await seedAtNoon(page)
  const bodies: Record<string, unknown>[] = []
  const auth: (string | undefined)[] = []
  let status = 200
  await page.route('**/chat/completions', (route) => {
    bodies.push(route.request().postDataJSON())
    auth.push(route.request().headers().authorization)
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
  // A saved model is the one that is sent
  status = 200
  await page.getByRole('button', { name: 'Add model' }).click()
  await page.getByRole('button', { name: /Haiku Five/ }).click()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(bodies.at(-1)).toMatchObject({ model: 'anthropic/claude-haiku-5.5' })
  // Delete asks first
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog', { name: 'Delete the API key?' }).getByRole('button', { name: 'Delete key' }).click()
  await expect(page.getByTestId('ai-key-mask')).toHaveCount(0)
  // Every test request carried the saved key
  expect(auth).toEqual([`Bearer ${KEY}`, `Bearer ${KEY}`, `Bearer ${KEY}`])
})

const KEY_REMOVED = 'The API key was removed because the provider changed. Enter the key for the new provider.'

/** After a provider change: waits for the hint that the old key is gone, then types and saves a new one. */
async function enterKey(page: Page, key = KEY) {
  await expect(page.getByText(KEY_REMOVED)).toBeVisible()
  await page.getByLabel('API key').pressSequentially(key)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('ai-key-mask')).toHaveText(`Saved key: sk-…${key.slice(-4)}`)
}

test('provider switch: OpenAI and own address change the request URL', async ({ page }) => {
  await seedAtNoon(page)
  const urls: string[] = []
  await page.route('**/chat/completions', (route) => {
    urls.push(route.request().url())
    return answer({ ok: true })(route)
  })
  await enableAi(page)
  await page.getByRole('radio', { name: 'OpenAI' }).click()
  await enterKey(page)
  await page.getByRole('button', { name: 'Add model' }).click()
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
  await enterKey(page)
  await page.getByRole('button', { name: 'Add model' }).click()
  await page.getByLabel('Model ID').fill('llava')
  await page.getByLabel('Model ID').press('Enter')
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(urls).toEqual(['https://api.openai.com/v1/chat/completions', `${own}/chat/completions`])
})

test('provider switch removes the key and asks for consent again; the key never reaches the new host', async ({ page }) => {
  await seedAtNoon(page)
  const auth: string[] = []
  await page.route('**/chat/completions', (route) => {
    auth.push(route.request().headers().authorization ?? '')
    return answer({ ok: true })(route)
  })
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
  // Another provider: the stored key is gone, with a hint why
  await page.getByRole('radio', { name: 'OpenAI' }).click()
  await expect(page.getByText(KEY_REMOVED)).toBeVisible()
  await expect(page.getByTestId('ai-key-mask')).toHaveCount(0)
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Add your API key under More → AI assistant.')
  expect(auth).toEqual([])
  // A key for the new provider; the next AI action asks again what leaves the device
  await enterKey(page, 'sk-openai-test-9876')
  await expect(page.getByText(KEY_REMOVED)).toHaveCount(0)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').pressSequentially('Porridge')
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  const sheet = page.getByRole('dialog', { name: 'What leaves this device' })
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('looked up on Open Food Facts')
  await expect(sheet).toContainText('may use its maker’s online service')
})

test('the key hint goes once a key is saved or deleted; undoing a model removal keeps the new provider', async ({ page }) => {
  await seedAtNoon(page)
  const urls: string[] = []
  await page.route('**/chat/completions', (route) => {
    urls.push(route.request().url())
    return answer({ ok: true })(route)
  })
  await enableAi(page)
  await page.getByRole('button', { name: 'Add model' }).click()
  await page.getByRole('button', { name: /Haiku Five/ }).click()
  await page.getByRole('button', { name: 'Remove Haiku Five' }).click()
  // Provider changed while the undo is still offered; undo brings back the model only
  await page.getByRole('radio', { name: 'OpenAI' }).click()
  await expect(page.getByText(KEY_REMOVED)).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Name of anthropic/claude-haiku-5.5')).toBeVisible()
  await enterKey(page)
  await expect(page.getByText(KEY_REMOVED)).toHaveCount(0)
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(urls).toEqual(['https://api.openai.com/v1/chat/completions'])
  // Deleting the key by hand: no "provider changed" hint
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog', { name: 'Delete the API key?' }).getByRole('button', { name: 'Delete key' }).click()
  await expect(page.getByTestId('ai-key-mask')).toHaveCount(0)
  await expect(page.getByText(KEY_REMOVED)).toHaveCount(0)
})

test('another sync server address asks for consent again before AI requests go there', async ({ page }) => {
  await seedAtNoon(page)
  await page.route('**/state', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }))
  await page.route('**/ai/v1/chat/completions', (route) => answer({ ok: true })(route))
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Storage & Sync/ }).click()
  await page.getByLabel('Sync token (optional)').pressSequentially('sync-tok')
  await page.getByRole('radio', { name: /^Self-Hosted Pi Sync/ }).click()
  await back(page)
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await page.getByRole('switch', { name: 'AI assistant' }).click()
  await page.getByRole('radio', { name: 'Via my server' }).click()
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
  await back(page)
  // Another server address: AI requests would now go there
  await page.getByRole('button', { name: /^Storage & Sync/ }).click()
  const url = page.getByLabel('Server URL')
  await url.clear()
  await url.pressSequentially('/other-api')
  await url.press('Tab')
  await back(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').pressSequentially('Porridge')
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await expect(page.getByRole('dialog', { name: 'What leaves this device' })).toBeVisible()
})

test('own address with plain http:// shows a hint', async ({ page }) => {
  await seedAtNoon(page)
  await enableAi(page, { key: false })
  await page.getByRole('radio', { name: 'Own address' }).click()
  const hint = page.getByText('This address uses plain http://, so your API key', { exact: false })
  await page.getByLabel('API address').pressSequentially('https://ai.example/v1')
  await expect(hint).toHaveCount(0)
  await page.getByLabel('API address').clear()
  await page.getByLabel('API address').pressSequentially('http://ai.example/v1')
  await expect(hint).toBeVisible()
})

test('"Delete everything on this device" also removes the AI key', async ({ page }) => {
  await seedAtNoon(page)
  await enableAi(page)
  await back(page)
  await page.getByRole('button', { name: /^Device & Data/ }).click()
  await page.getByRole('button', { name: 'Reset all data' }).click()
  await page.getByRole('dialog', { name: 'Delete all local data?' }).getByRole('button', { name: 'Delete everything on this device' }).click()
  // The reset is done once the empty app shows its start screen
  await expect(page.getByRole('button', { name: /^Start fresh/ })).toBeVisible()
  // Data again (the reset left an empty app): the AI page shows no stored key
  await seedAtNoon(page)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  // The reset switched the module off as well
  const on = page.getByRole('switch', { name: 'AI assistant' })
  await expect(on).toHaveAttribute('aria-checked', 'false')
  await on.click()
  await expect(page.getByLabel('API key')).toBeVisible()
  await expect(page.getByTestId('ai-key-mask')).toHaveCount(0)
})

test('models: search, badges, filter, own names, one model per feature, warning, removal', async ({ page }) => {
  await seedAtNoon(page)
  const sent: string[] = []
  await page.route('**/chat/completions', (route) => {
    sent.push(route.request().postDataJSON().model)
    return answer({ ok: true })(route)
  })
  await enableAi(page)
  await page.getByRole('button', { name: 'Add model' }).click()
  const results = page.getByRole('list', { name: 'Search results' })
  await expect(results.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: 'Audio', exact: true }).click()
  await expect(results.getByRole('listitem')).toHaveCount(1)
  await expect(results).toContainText('Voice One')
  await page.getByRole('button', { name: 'Audio', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search models' }).fill('haiku')
  await expect(results.getByRole('listitem')).toHaveCount(1)
  await results.getByRole('button').click()
  // The first saved model is assigned to every feature but Speech (it reports no audio); it can be renamed
  await expect(page.getByTestId('ai-assign-label')).toHaveValue(/.+/)
  await expect(page.getByTestId('ai-assign-speech')).toHaveValue('')
  await page.getByLabel('Name of anthropic/claude-haiku-5.5').fill('My fast one')
  await page.getByLabel('Name of anthropic/claude-haiku-5.5').press('Enter')
  await expect(page.getByTestId('ai-assign-label').locator('option', { hasText: 'My fast one' })).toHaveCount(1)
  // Assigned to speech by hand: the provider reports image only → warning; a second model for speech
  await page.getByTestId('ai-assign-speech').selectOption({ label: 'My fast one' })
  await expect(page.getByText('This model does not report audio input.')).toBeVisible()
  await page.getByRole('button', { name: 'Add model' }).click()
  await page.getByRole('button', { name: /Voice One/ }).click()
  await page.getByTestId('ai-assign-speech').selectOption({ label: 'Voice One' })
  await expect(page.getByText('This model does not report audio input.')).toHaveCount(0)
  // "Test" uses the text model (Describe): reassign it and check what is sent
  await page.getByTestId('ai-assign-describe').selectOption({ label: 'Voice One' })
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(sent).toEqual(['vendor/voice-one'])
  // Removing a model clears its assignments (and can be undone)
  await page.getByRole('button', { name: 'Remove Voice One' }).click()
  await expect(page.getByTestId('ai-assign-describe')).toHaveValue('')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Name of vendor/voice-one')).toBeVisible()
})

test('models: list not reachable → manual ID', async ({ page }) => {
  await seedAtNoon(page)
  await page.route('**/models', (r) => r.abort())
  const sent: string[] = []
  await page.route('**/chat/completions', (route) => {
    sent.push(route.request().postDataJSON().model)
    return answer({ ok: true })(route)
  })
  await enableAi(page)
  await page.getByRole('button', { name: 'Add model' }).click()
  await expect(page.getByText('The model list could not be loaded.', { exact: false })).toBeVisible()
  await page.getByLabel('Model ID').fill('my/own-model')
  await page.getByRole('button', { name: 'Add by ID' }).click()
  await expect(page.getByLabel('Name of my/own-model')).toHaveValue('my/own-model')
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(sent).toEqual(['my/own-model'])
})

test('consent: "What leaves this device" can be read and agreed to', async ({ page }) => {
  await seedAtNoon(page)
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  const sheet = page.getByRole('dialog', { name: 'What leaves this device' })
  await expect(sheet).toContainText('Your history, weight and goals stay here.')
  await sheet.getByRole('button', { name: 'Not now' }).click()
  await expect(sheet).toHaveCount(0)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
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
  await seedAtNoon(page)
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
  await consent(page)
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
  await seedAtNoon(page)
  let reply: unknown = label({ kcal: 780, protein: 60, carbs: 0, fat: 60, uncertain: [] })
  await page.route('**/chat/completions', (route) => answer(reply)(route))
  await enableAi(page)
  const dlg = await unknownBarcode(page, '4000000000051')
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  let sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  await consent(page)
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
  await seedAtNoon(page)
  const dlg = await unknownBarcode(page, '4000000000061')
  await expect(dlg.getByRole('button', { name: 'Photograph the nutrition table' })).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Create as a food' }).click()
  await expect(dlg.getByRole('button', { name: 'Photograph the nutrition table' })).toHaveCount(0)
})

/**
 * The seed plus foods with their own units (eggs by the piece, toast by the slice) and several breads; the clock fixed
 * at `now` (default noon of {@link MIDWEEK}, as `seedAtNoon`).
 */
async function seedFoods(page: Page, now: Date = MIDWEEK) {
  await page.clock.setFixedTime(now)
  await page.goto('./')
  const s = syntheticState(now)
  const extra = [
    {
      id: 'eggs',
      name: 'Eier',
      logCount: 30,
      lastLogged: '2026-11-01',
      per100g: { calories: 155, protein: 13, carbs: 1, fat: 11 },
      portions: [{ label: 'Stück', grams: 60 }],
    },
    { id: 'wbread', name: 'Vollkornbrot', logCount: 10, lastLogged: '2026-11-01', per100g: { calories: 220, protein: 8, carbs: 40, fat: 2 } },
    { id: 'rbread', name: 'Roggenbrot', logCount: 9, lastLogged: '2026-11-01', per100g: { calories: 210, protein: 7, carbs: 41, fat: 1 } },
  ]
  // The seed's toast is logged by the slice here
  const foods = (s.state.foods as { id: string; portions?: unknown[]; defaultServing?: unknown }[]).map((f) =>
    f.id === 'toast' ? { ...f, portions: [{ label: 'Scheibe', grams: 37.5 }], defaultServing: { label: 'Scheibe', qty: 2, grams: 75 } } : f,
  )
  s.state.foods = [...foods, ...extra] as typeof s.state.foods
  await writeState(page, s)
  await page.reload()
  await expect(page.locator('nav')).toBeVisible()
}

const parsed = {
  hourHint: null,
  items: [
    { name: 'Eier', quantity: 2, unit: 'piece', alternatives: [] },
    { name: 'Toast', quantity: 1, unit: 'slice', alternatives: [] },
    { name: 'Brot', quantity: null, unit: null, alternatives: ['Vollkornbrot', 'Roggenbrot'] },
    { name: 'Zaubertrank', quantity: 1, unit: 'cup', alternatives: [] },
  ],
}

test('describe: ambiguous and missing items', async ({ page }) => {
  await seedFoods(page)
  const sent: Record<string, unknown>[] = []
  await page.route('**/chat/completions', (route) => {
    sent.push(route.request().postDataJSON())
    return answer(parsed)(route)
  })
  await page.route('**/cgi/search.pl**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 0, products: [] }) }))
  await enableAi(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  // Speech is off by default: no microphone
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await expect(dlg.getByRole('button', { name: 'Speak' })).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Back', exact: true }).click()
  // A text with commas and nothing in the catalog offers "as several foods"
  const text = '2 Eier, 1 Scheibe Toast, Brot, Zaubertrank'
  await dlg.locator('input[type=search]').fill(text)
  await dlg.getByRole('button', { name: `Add “${text}” as several foods` }).click()
  await expect(dlg.getByLabel('What did you eat?')).toHaveValue(text)
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await consent(page)

  const review = dlg.getByTestId('describe-review')
  await expect(review.locator('li').nth(0)).toContainText('Eier')
  await expect(review.locator('li').nth(0)).toContainText('2 Stück')
  await expect(review.locator('li').nth(0)).toContainText('from: 2 Eier')
  await expect(review.locator('li').nth(1)).toContainText('1 Scheibe')
  await expect(review.getByText('Brot – which one?')).toBeVisible()
  await expect(review.getByText('Not found: Zaubertrank')).toBeVisible()
  const toPlate = dlg.getByRole('button', { name: /^Add to plate/ })
  await expect(toPlate).toBeDisabled()
  await expect(dlg.getByText('Choose a food for 1 line first.')).toBeVisible()
  await review.getByRole('radio', { name: /^Vollkornbrot/ }).click()
  await expect(toPlate).toHaveText('Add to plate (3)')
  await expect(dlg.getByText('1 line without a food is left out.')).toBeVisible()
  // Replace the missing line from the search (prefilled with its name)
  await review.locator('li').nth(3).getByRole('button', { name: 'Search', exact: true }).click()
  await expect(dlg.locator('input[type=search]')).toHaveValue('Zaubertrank')
  await dlg.locator('input[type=search]').fill('milch')
  await dlg.getByRole('button', { name: 'Add Milch 1,5 % to plate' }).click()
  await expect(review.locator('li').nth(3)).toContainText('Milch 1,5 %')
  // The preview's sum is the plate's sum, rounded the same way
  const preview = await dlg.getByTestId('describe-sum').textContent()
  expect(preview).toMatch(/^[\d,]+ kcal · \d+ P · \d+ F · \d+ C$/)
  await toPlate.click()
  await expect(dlg.getByText('Plate · 4 foods')).toBeVisible()
  await expect(dlg.getByText(preview!, { exact: true })).toBeVisible()
  // Only the text and the language were sent
  const user = (sent[0].messages as { role: string; content: { type: string; text?: string }[] }[])[1].content
  expect(user).toEqual([{ type: 'text', text: `App language: en. Text: ${text}` }])
})

test('describe: an error keeps the text', async ({ page }) => {
  await seedFoods(page)
  await page.route('**/chat/completions', (route) => answer({}, 503)(route))
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').fill('Porridge mit Banane')
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await expect(dlg.getByRole('alert')).toHaveText('The provider is busy right now. Try again or enter it by hand.')
  await expect(dlg.getByLabel('What did you eat?')).toHaveValue('Porridge mit Banane')
  await dlg.getByRole('button', { name: 'To the search' }).click()
  await expect(dlg.locator('input[type=search]')).toBeVisible()
})

const suggestions = {
  suggestions: [
    {
      title: 'Porridge',
      reason: 'Oats and milk cover much of the carbs that are left.',
      parts: [
        { id: 'oats', grams: 60 },
        { id: 'milk', grams: 200 },
      ],
    },
    { title: 'Pizza', reason: 'Not in your list.', parts: [{ id: 'pizza-123', grams: 300 }] },
    {
      title: 'Egg toast',
      reason: 'Eggs bring protein.',
      parts: [
        { id: 'eggs', grams: 120 },
        { id: 'toast', grams: 75 },
      ],
    },
  ],
}

async function openWhatFits(page: Page) {
  await tab(page, 'Overview')
  await page.getByTestId('today-card').getByRole('radio', { name: 'Left' }).click()
  await page.getByRole('button', { name: 'What fits?' }).click()
  return page.getByRole('dialog', { name: 'What fits?' })
}

test('what fits: suggestion to plate', async ({ page }) => {
  await seedFoods(page)
  await page.route('**/chat/completions', (route) => answer(suggestions)(route))
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByLabel('Or ask in your own words').fill('Something with oats')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  const cards = sheet.getByTestId('whatfits-list').locator(':scope > li')
  await expect(cards).toHaveCount(2) // the one with an id that was not sent is gone
  // Numbers from the app: 60 g oats (372 kcal/100 g) + 200 ml milk (47 kcal/100 g) = 317 kcal
  await expect(cards.first().getByTestId('whatfits-sum')).toHaveText('317 kcal · 15 P · 7 F · 45 C')
  await expect(cards.first()).toContainText('Oats and milk cover much of the carbs that are left.')
  await cards.first().getByRole('button', { name: 'Add to Plate' }).click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await expect(dlg.getByText('Plate · 2 foods')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeAttached()
})

test('what fits: request body carries only candidates and remaining targets', async ({ page }) => {
  await seedFoods(page)
  const bodies: string[] = []
  await page.route('**/chat/completions', (route) => {
    bodies.push(route.request().postData() ?? '')
    return answer(suggestions)(route)
  })
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
  // From the logger's chip row
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  await page.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'What fits?' }).click()
  const sheet = page.getByRole('dialog', { name: 'What fits?' })
  const rest = (await sheet.getByTestId('whatfits-rest').textContent()) ?? ''
  const kcal = rest.match(/Left today: ([\d,]+) kcal/)![1].replace(/,/g, '')
  await sheet.getByLabel('Or ask in your own words').fill('+30 g protein')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await expect(sheet.getByTestId('whatfits-list').locator(':scope > li')).toHaveCount(2)
  const body = JSON.parse(bodies[0]) as { messages: { content: unknown }[] }
  const text = JSON.stringify(body.messages)
  expect(text).toContain('Question: +30 g protein')
  expect(text).toContain(`Remaining today: ${kcal} kcal`)
  expect(text).toContain('\\"id\\":\\"oats\\"')
  for (const word of ['weight', 'Weight', 'goal', 'trend', 'expenditure', 'tdee', 'history']) expect(text).not.toContain(word)
  // "Other suggestions" names the shown ones
  await sheet.getByRole('button', { name: 'Other suggestions' }).click()
  await expect.poll(() => bodies.length).toBe(2)
  expect(bodies[1]).toContain('Do not suggest these again: Porridge; Egg toast')
})

test('what fits: fewer than five foods sends nothing', async ({ page }) => {
  await seedAtNoon(page) // three foods only
  let requests = 0
  await page.route('**/chat/completions', (route) => {
    requests++
    return answer(suggestions)(route)
  })
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
  const sheet = await openWhatFits(page)
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await expect(sheet.getByRole('alert')).toHaveText('Log a few more foods first – suggestions come from your own catalog.')
  expect(requests).toBe(0)
})

test('route via my server: the request goes to the own server with the sync token, no key needed', async ({ page }) => {
  await seedAtNoon(page)
  await page.route('**/api/state', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }))
  const calls: { url: string; auth?: string }[] = []
  await page.route('**/api/ai/v1/chat/completions', (route) => {
    calls.push({ url: new URL(route.request().url()).pathname, auth: route.request().headers().authorization })
    return answer({ ok: true })(route)
  })
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Storage & Sync/ }).click()
  await page.getByLabel('Sync token (optional)').fill('sync-tok')
  await page.getByRole('radio', { name: /^Self-Hosted Pi Sync/ }).click()
  await back(page)
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await page.getByRole('switch', { name: 'AI assistant' }).click()
  await page.getByRole('radio', { name: 'Via my server' }).click()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.getByText('Key works')).toBeVisible()
  expect(calls).toEqual([{ url: '/api/ai/v1/chat/completions', auth: 'Bearer sync-tok' }])
})

/** Every AI entry point there is (or not): logger search, its chips, the day card, an unknown scan, a new food. */
async function entryPoints(page: Page, visible: boolean) {
  const n = visible ? 1 : 0
  await tab(page, 'Overview')
  await page.getByTestId('today-card').getByRole('radio', { name: 'Left' }).click()
  await expect(page.getByRole('button', { name: 'What fits?' })).toHaveCount(n)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await expect(dlg.getByRole('button', { name: 'Describe what you ate' })).toHaveCount(n)
  await expect(dlg.getByRole('button', { name: 'What fits?' })).toHaveCount(n)
  await dlg.locator('input[type=search]').fill('2 eier, toast')
  await expect(dlg.getByRole('button', { name: /as several foods$/ })).toHaveCount(n)
  await dlg.locator('input[type=search]').fill('')
  await dlg.getByRole('button', { name: 'New food' }).click()
  await expect(dlg.getByRole('button', { name: 'Photograph the nutrition table' })).toHaveCount(n)
  await closeSheet(page)
  await page
    .getByRole('dialog', { name: 'Discard draft?' })
    .waitFor({ timeout: 500 })
    .catch(() => {})
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('offline hides every AI entry point', async ({ page, context }) => {
  await seedFoods(page)
  await enableAi(page)
  await entryPoints(page, true)
  await context.setOffline(true)
  await entryPoints(page, false)
  await context.setOffline(false)
})

test('switching AI off hides every entry point', async ({ page }) => {
  await seedFoods(page)
  await enableAi(page)
  await entryPoints(page, true)
  await tab(page, 'More')
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await page.getByRole('switch', { name: 'AI assistant' }).click()
  await back(page)
  await expect(page.getByRole('button', { name: /^AI assistant/ })).toContainText('Off')
  await entryPoints(page, false)
})

test('refusal and truncated answers show the manual way', async ({ page }) => {
  await seedFoods(page)
  let reply: Record<string, unknown> = { finish_reason: 'stop', message: { role: 'assistant', content: '', refusal: 'I cannot help with that.' } }
  await page.route('**/chat/completions', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ choices: [reply] }) }))
  await enableAi(page)
  await page.getByRole('button', { name: 'What leaves this device?' }).click()
  await consent(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  // Refusal while describing → plain text, "Try again" and the way by hand
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').fill('Kuchen')
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await expect(dlg.getByRole('alert')).toHaveText('No usable answer came back. Enter it by hand.')
  await expect(dlg.getByRole('button', { name: 'Try again' })).toBeVisible()
  await dlg.getByRole('button', { name: 'To the search' }).click()
  // Truncated while reading a label → "Fill in by hand" opens the empty editor
  reply = { finish_reason: 'length', message: { role: 'assistant', content: '{"name":' } }
  await dlg.getByRole('button', { name: 'New food' }).click()
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  const sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  await expect(sheet.getByRole('alert')).toHaveText('No usable answer came back. Enter it by hand.')
  await sheet.getByRole('button', { name: 'Fill in by hand' }).click()
  await expect(dlg.getByRole('heading', { name: 'New food' })).toBeVisible()
})

// ---- Speech through the model assigned to "Speech" (R41): fake microphone, provider call intercepted
test.describe('speech by model', () => {
  // The fake microphone comes from the launch flags in playwright.config.ts
  test.use({ permissions: ['microphone'] })

  /** AI on, Voice One saved and assigned to Speech, speech input switched on; the Describe page open. */
  async function openSpeech(page: Page, { model = 'Voice One' }: { model?: string } = {}) {
    await seedFoods(page)
    await enableAi(page)
    await page.getByRole('button', { name: 'Add model' }).click()
    await page.getByRole('button', { name: new RegExp(model) }).click()
    await page.getByTestId('ai-assign-speech').selectOption({ label: model })
    await page.getByRole('switch', { name: 'Speech input' }).click()
    await tab(page, 'Journal')
    await page.getByLabel('Log food at 18:00').click()
    const dlg = page.getByRole('dialog', { name: 'Log food' })
    await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
    return dlg
  }

  test('recording goes to the Speech model as audio and ends in the review', async ({ page }) => {
    const sent: Record<string, unknown>[] = []
    await page.route('**/chat/completions', (route) => {
      sent.push(route.request().postDataJSON())
      return answer({ hourHint: null, items: [{ name: 'Eier', quantity: 2, unit: 'piece', alternatives: [] }] })(route)
    })
    await page.route('**/cgi/search.pl**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 0, products: [] }) }))
    const dlg = await openSpeech(page)
    await dlg.getByRole('button', { name: 'Speak' }).click()
    // Audio leaves the device: the consent says so, and nothing is sent before it is agreed to
    await expect(page.getByRole('dialog', { name: 'What leaves this device' })).toContainText('voice recording is sent to it as audio')
    expect(sent).toHaveLength(0)
    await consent(page)
    await expect(dlg.getByTestId('recording').getByRole('status')).toContainText('Recording')
    await page.waitForTimeout(1200)
    await dlg.getByRole('button', { name: 'Stop' }).click()
    const review = dlg.getByTestId('describe-review')
    await expect(review.locator('li').nth(0)).toContainText('Eier')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ model: 'vendor/voice-one' })
    const user = (sent[0].messages as { content: { type: string; input_audio?: { data: string; format: string }; text?: string }[] }[])[1].content
    expect(user[0].type).toBe('input_audio')
    expect(user[0].input_audio?.format).toBe('wav')
    expect(atob(user[0].input_audio!.data).slice(0, 4)).toBe('RIFF')
    expect(user[1]).toMatchObject({ type: 'text', text: expect.stringContaining('App language: en') })
    expect(user).toHaveLength(2)
  })

  test('a model that cannot take audio: change model or browser recognition', async ({ page }) => {
    let calls = 0
    await page.route('**/chat/completions', (route) => {
      calls++
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 400, message: 'No endpoints found that support input audio' } }),
      })
    })
    const dlg = await openSpeech(page)
    await dlg.getByRole('button', { name: 'Speak' }).click()
    await consent(page)
    await page.waitForTimeout(1200)
    await dlg.getByRole('button', { name: 'Stop' }).click()
    await expect(dlg.getByRole('alert')).toHaveText('This model cannot listen to audio.')
    expect(calls).toBe(1)
    // Browser recognition: the old way, no further request
    await dlg.getByRole('button', { name: 'Use browser speech recognition' }).click()
    await expect(dlg.getByRole('alert')).toHaveCount(0)
    expect(calls).toBe(1)
    // It stays that way: the Speech model is unassigned
    await closeSheet(page)
    await tab(page, 'More')
    await page.getByRole('button', { name: /^AI assistant/ }).click()
    await expect(page.getByTestId('ai-assign-speech')).toHaveValue('')
  })

  test('the provider reports no audio for the model: nothing is sent; Change model lands on the Speech field', async ({ page }) => {
    let calls = 0
    await page.route('**/chat/completions', (route) => {
      calls++
      return route.abort()
    })
    const dlg = await openSpeech(page, { model: 'Haiku Five' })
    await dlg.getByRole('button', { name: 'Speak' }).click()
    await expect(dlg.getByRole('alert')).toHaveText('This model cannot listen to audio.')
    await expect(page.getByRole('dialog', { name: 'What leaves this device' })).toHaveCount(0)
    expect(calls).toBe(0)
    await dlg.getByRole('button', { name: 'Change model' }).click()
    await expect(page.getByTestId('ai-assign-speech')).toBeFocused()
    expect(calls).toBe(0)
  })
})

// ---- R42: chips from the rest, day plan, new foods
/** {@link MIDWEEK} at `hour`:30 (for tests about a time of day). */
const midweekAt = (hour: number) => {
  const d = new Date(MIDWEEK)
  d.setHours(hour, 30, 0, 0)
  return d
}
const part = (id: string, grams: number) => ({ id, grams, name: null, estimate: null })
const newPart = (name: string, grams: number, estimate: Record<string, number> | null) => ({ id: null, name, grams, estimate })

test('what fits: chips come from today’s rest, with numbers', async ({ page }) => {
  await seedFoods(page)
  await enableAi(page)
  const sheet = await openWhatFits(page)
  const rest = (await sheet.getByTestId('whatfits-rest').textContent()) ?? ''
  const [, kcal, p, f, c] = rest.match(/Left today: ([\d,]+) kcal · P (\d+) · F (\d+) · C (\d+)/)!
  expect(Number(kcal.replace(/,/g, ''))).toBeGreaterThanOrEqual(400)
  const chips = sheet.getByRole('group', { name: 'Quick questions' }).getByRole('button')
  const texts = await chips.allInnerTexts()
  expect(texts[0]).toBe('Rest of the day')
  expect(texts.at(-1)).toBe('~300 kcal snack')
  // Each open macro shows what is left; they are in the order of the largest relative gap
  expect(texts).toContain(`+${p} g protein`)
  expect(texts).toContain(`+${f} g fat`)
  expect(texts).toContain(`Fill carbs (~${c} g)`)
  await expect(chips.first()).toHaveAttribute('aria-pressed', 'true')
  await chips.nth(1).click()
  await expect(chips.nth(1)).toHaveAttribute('aria-pressed', 'true')
  // The field stays empty (the chip shows as placeholder); typing replaces the chip, it is not appended to it
  const field = sheet.getByLabel('Or ask in your own words')
  await expect(field).toHaveValue('')
  await expect(field).toHaveAttribute('placeholder', texts[1])
  await field.pressSequentially('Something with oats')
  await expect(field).toHaveValue('Something with oats')
  await expect(chips.nth(1)).toHaveAttribute('aria-pressed', 'false')
  await field.clear()
  await expect(chips.nth(1)).toHaveAttribute('aria-pressed', 'true')
})

test('what fits: rest of the day is a plan of the meals still ahead, each to the plate with its time', async ({ page }) => {
  await seedFoods(page, midweekAt(9))
  const sent: Record<string, unknown>[] = []
  await page.route('**/chat/completions', (route) => {
    sent.push(route.request().postDataJSON())
    return answer({
      meals: [
        { slot: 'dinner', title: 'Egg toast', reason: 'Eggs bring protein.', parts: [part('eggs', 120), part('toast', 75)] },
        { slot: 'lunch', title: 'Porridge', reason: 'Oats and milk.', parts: [part('oats', 60), part('milk', 200)] },
        { slot: 'snack', title: 'Milk', reason: 'A light snack.', parts: [part('milk', 250)] },
        { slot: 'breakfast', title: 'Not asked', reason: '', parts: [part('oats', 40)] },
      ],
    })(route)
  })
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  // Breakfast is over at 09:30: lunch, snack and dinner; the order is the order of the day
  const cards = sheet.getByTestId('whatfits-list').locator(':scope > li')
  await expect(cards).toHaveCount(3)
  await expect(cards.nth(0)).toContainText('12:00 · Lunch · about')
  await expect(cards.nth(1)).toContainText('15:00 · Snack')
  await expect(cards.nth(2)).toContainText('19:00 · Dinner')
  const asked = JSON.stringify(sent[0].messages)
  expect(asked).toContain('Meals to plan')
  for (const slot of ['lunch', 'snack', 'dinner']) expect(asked).toContain(`\\"slot\\":\\"${slot}\\"`)
  expect(asked).not.toContain('breakfast')
  // Numbers: the app computes them, the plan total is the sum of the meals
  await expect(cards.nth(0).getByTestId('whatfits-sum')).toHaveText('317 kcal · 15 P · 7 F · 45 C')
  await expect(sheet.getByTestId('whatfits-plan-total')).toContainText('Plan:')
  // The lunch goes to the plate at 12:00
  await cards.nth(0).getByRole('button', { name: 'Add to plate · 12:00' }).click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await expect(dlg.getByText('Plate · 2 foods')).toBeVisible()
  await expect(dlg.getByRole('button', { name: /When: .* · 12:00/ })).toBeVisible()
  // The plan stays: the other meals can still be added, the added one is marked
  await closeSheet(page)
  const again = await openWhatFits(page)
  await expect(again.getByTestId('whatfits-meal-dinner')).toBeVisible()
  await expect(again.getByTestId('whatfits-meal-lunch')).toContainText('Added to the plate')
})

test('what fits: after the last meal slot there is one evening meal in the next hour', async ({ page }) => {
  await seedFoods(page, midweekAt(21))
  await page.route('**/chat/completions', (route) => answer({ meals: [{ slot: 'evening', title: 'Milk', reason: 'r', parts: [part('milk', 300)] }] })(route))
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  await expect(sheet.getByTestId('whatfits-list').locator(':scope > li')).toHaveCount(1)
  await expect(sheet.getByTestId('whatfits-meal-evening')).toContainText('22:00 · Evening')
})

const offProduct = (code: string, name: string, kcal: number, p: number, c: number, f: number) => ({
  code,
  product_name: name,
  nutriments: { 'energy-kcal_100g': kcal, proteins_100g: p, carbohydrates_100g: c, fat_100g: f },
})

test('new foods: own catalog → Open Food Facts (selectable) → estimate; saved only when added', async ({ page }) => {
  await seedFoods(page)
  const searches: string[] = []
  await page.route('**/cgi/search.pl**', (route) => {
    const q = new URL(route.request().url()).searchParams.get('search_terms') ?? ''
    searches.push(q)
    const products = /banane/i.test(q) ? [offProduct('4001', 'Banane Bio', 90, 1.1, 20, 0.3), offProduct('4002', 'Banane Chips', 520, 2, 58, 30)] : []
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: products.length, products }) })
  })
  const sent: Record<string, unknown>[] = []
  await page.route('**/chat/completions', (route) => {
    sent.push(route.request().postDataJSON())
    return answer({
      suggestions: [
        {
          title: 'Oats and fruit',
          reason: 'Fruit adds carbs.',
          parts: [
            part('oats', 60),
            newPart('Banane', 120, { kcal: 89, protein: 1.1, fat: 0.3, carbs: 20.2 }),
            newPart('Eier', 60, { kcal: 155, protein: 13, fat: 11, carbs: 1 }),
          ],
        },
        { title: 'Fruit bowl', reason: '', parts: [part('oats', 40), newPart('Seltsamfrucht', 100, { kcal: 60, protein: 1, fat: 0.5, carbs: 12 })] },
      ],
    })(route)
  })
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByLabel('Or ask in your own words').fill('Something sweet')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  const card = sheet.getByTestId('whatfits-list').locator(':scope > li').first()
  await expect(card).toContainText('Oats')
  // Own catalog first: "Eier" is found there and is not searched online; "Banane" and "Seltsamfrucht" are
  expect(searches.sort()).toEqual(['Banane', 'Seltsamfrucht'])
  await expect(card).toContainText('Eier · 60 g')
  await expect(card.getByText('Open Food Facts', { exact: false })).toHaveCount(1)
  await expect(card.getByText('Estimated – check this value', { exact: false })).toHaveCount(0)
  // Open Food Facts: the best hit, 120 g · 90 kcal/100 g = 108 kcal; the other hit can be picked
  await expect(card).toContainText('Banane Bio · 120 g')
  const others = card.getByRole('button', { name: 'Other matches' })
  expect((await others.boundingBox())!.height).toBeGreaterThanOrEqual(44) // a full-size target, not a link in the text
  await others.click()
  await card.getByRole('radio', { name: /Banane Chips/ }).click()
  await expect(card).toContainText('Banane Chips · 120 g')
  await card.getByRole('radio', { name: /Banane Bio/ }).click()
  // The sum is computed by the app: oats 223 + banana (Open Food Facts, 90 kcal/100 g) 108 + eggs 93 = 424 kcal
  await expect(card.getByTestId('whatfits-sum')).toHaveText('424 kcal · 17 P · 11 F · 60 C')
  // No hit at all: the estimate, always marked, in the second suggestion
  const second = sheet.getByTestId('whatfits-list').locator(':scope > li').nth(1)
  await expect(second).toContainText('Seltsamfrucht · 100 g')
  await expect(second.getByText('Estimated – check this value', { exact: false })).toHaveCount(1)
  await expect(card.getByText('Estimated – check this value', { exact: false })).toHaveCount(0)
  await expect(sheet.getByText('Estimated foods are saved to your catalog when you add them.')).toBeVisible()
  // The estimate says "Estimated" and the prompt let the model name new foods
  expect(JSON.stringify(sent[0].messages)).toContain('not in the list')
  // Nothing is stored before adding
  const stored = async () => JSON.stringify(await readState(page))
  expect(await stored()).not.toContain('Seltsamfrucht')
  expect(await stored()).not.toContain('Banane Bio')
  await second.getByRole('button', { name: 'Add to Plate' }).click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await expect(dlg.getByText('Plate · 2 foods')).toBeVisible()
  // Adding is the confirmation: the estimated food is in the catalog now, marked as estimated
  await expect.poll(stored).toContain('Seltsamfrucht')
  expect(await stored()).toContain('"estimated":true')
  expect(await stored()).not.toContain('Banane Bio')
})

test('new foods: nothing found on Open Food Facts → the estimate; an implausible estimate leaves the food out', async ({ page }) => {
  await seedFoods(page)
  await page.route('**/cgi/search.pl**', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 0, products: [] }) }))
  await page.route('**/chat/completions', (route) =>
    answer({
      suggestions: [
        {
          title: 'Mixed',
          reason: '',
          parts: [
            part('oats', 50),
            newPart('Wunderbeere', 80, { kcal: 40, protein: 1, fat: 0.2, carbs: 8 }),
            newPart('Fantasiepulver', 30, { kcal: 900, protein: 80, fat: 5, carbs: 5 }),
          ],
        },
      ],
    })(route),
  )
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByLabel('Or ask in your own words').fill('Something')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  const card = sheet.getByTestId('whatfits-list').locator(':scope > li').first()
  await expect(card).toContainText('Wunderbeere · 80 g')
  await expect(card.getByText('Estimated – check this value', { exact: false })).toHaveCount(1)
  // Implausible estimate (900 kcal with 80 g protein) is dropped, and there is no hit either: left out
  await expect(card).not.toContainText('Fantasiepulver')
})

// ---- Error, retry and cancel in the three flows
const BUSY = 'The provider is busy right now. Try again or enter it by hand.'

/** Answers chat/completions with 503 (the provider is busy, the app's own retry included) until `recover()`, then with `json`. */
async function busyFirst(page: Page, json: unknown) {
  let busy = true
  let calls = 0
  await page.route('**/chat/completions', (route) => {
    calls++
    return answer(json, busy ? 503 : 200)(route)
  })
  return {
    calls: () => calls,
    recover: () => {
      busy = false
    },
  }
}

test('describe: "Try again" after an error sends again and ends in the review', async ({ page }) => {
  await seedFoods(page)
  await page.route('**/cgi/search.pl**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 0, products: [] }) }))
  const provider = await busyFirst(page, { hourHint: null, items: [{ name: 'Eier', quantity: 2, unit: 'piece', alternatives: [] }] })
  await enableAi(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').pressSequentially('2 Eier')
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await consent(page)
  await expect(dlg.getByRole('alert')).toHaveText(BUSY)
  const before = provider.calls()
  provider.recover()
  await dlg.getByRole('button', { name: 'Try again' }).click()
  await expect(dlg.getByTestId('describe-review').locator('li').first()).toContainText('Eier')
  expect(provider.calls()).toBe(before + 1)
})

test('describe: "Cancel" stops the request and keeps the text', async ({ page }) => {
  await seedFoods(page)
  let calls = 0
  // The provider never answers: only "Cancel" ends the request
  await page.route('**/chat/completions', () => {
    calls++
  })
  await enableAi(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').pressSequentially('Porridge')
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await consent(page)
  await expect(dlg.getByText('Making a suggestion …')).toBeVisible()
  await expect.poll(() => calls).toBe(1)
  await dlg.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dlg.getByRole('button', { name: 'Make a suggestion' })).toBeEnabled()
  await expect(dlg.getByRole('alert')).toHaveCount(0)
  await expect(dlg.getByLabel('What did you eat?')).toHaveValue('Porridge')
})

test('what fits: "Try again" after an error sends again and shows the suggestions', async ({ page }) => {
  await seedFoods(page)
  const provider = await busyFirst(page, suggestions)
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByLabel('Or ask in your own words').pressSequentially('Something with oats')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  await expect(sheet.getByRole('alert')).toHaveText(BUSY)
  const before = provider.calls()
  provider.recover()
  await sheet.getByRole('button', { name: 'Try again' }).click()
  await expect(sheet.getByTestId('whatfits-list').locator(':scope > li')).toHaveCount(2)
  await expect(sheet.getByRole('alert')).toHaveCount(0)
  expect(provider.calls()).toBe(before + 1)
})

test('label photo: "Try again" after an error sends again and fills in the editor', async ({ page }) => {
  await seedAtNoon(page)
  const provider = await busyFirst(page, label())
  await enableAi(page)
  const dlg = await unknownBarcode(page, '4000000000071')
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  const sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  await consent(page)
  await expect(sheet.getByRole('alert')).toHaveText(BUSY)
  const before = provider.calls()
  provider.recover()
  await sheet.getByRole('button', { name: 'Try again' }).click()
  await expect(dlg.getByRole('textbox', { name: /^Name/ })).toHaveValue('Skyr Natur')
  expect(provider.calls()).toBe(before + 1)
})

/** Answers chat/completions with `json`, except the first call, which never answers (only "Cancel" ends it). */
async function hangFirst(page: Page, json: unknown) {
  let calls = 0
  await page.route('**/chat/completions', (route) => {
    calls++
    if (calls > 1) return answer(json)(route)
  })
  return () => calls
}

test('what fits: "Cancel" returns to the start and a new request works', async ({ page }) => {
  await seedFoods(page)
  const calls = await hangFirst(page, suggestions)
  await enableAi(page)
  const sheet = await openWhatFits(page)
  await sheet.getByLabel('Or ask in your own words').pressSequentially('Something with oats')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  await expect(sheet.getByText('Looking for combinations …')).toBeVisible()
  await expect.poll(calls).toBe(1)
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(sheet.getByText('Looking for combinations …')).toHaveCount(0)
  await expect(sheet.getByLabel('Or ask in your own words')).toBeEnabled()
  await expect(sheet.getByRole('alert')).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await expect(sheet.getByTestId('whatfits-list').locator(':scope > li')).toHaveCount(2)
  expect(calls()).toBe(2)
})

test('label photo: "Cancel" returns to the start and a new request works', async ({ page }) => {
  await seedAtNoon(page)
  const calls = await hangFirst(page, label())
  await enableAi(page)
  const dlg = await unknownBarcode(page, '4000000000081')
  await dlg.getByRole('button', { name: 'Photograph the nutrition table' }).click()
  const sheet = await photographTable(page)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  await consent(page)
  await expect(sheet.getByText('Reading label …')).toBeVisible()
  await expect.poll(calls).toBe(1)
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(sheet.getByText('Reading label …')).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Retake' })).toBeEnabled()
  await expect(sheet.getByRole('alert')).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Read values' }).click()
  await expect(dlg.getByRole('textbox', { name: /^Name/ })).toHaveValue('Skyr Natur')
  expect(calls()).toBe(2)
})

test('what fits: after a provider change "Other suggestions" asks for consent again first', async ({ page }) => {
  await seedFoods(page)
  let calls = 0
  await page.route('**/chat/completions', (route) => {
    calls++
    return answer(suggestions)(route)
  })
  await enableAi(page)
  let sheet = await openWhatFits(page)
  await sheet.getByLabel('Or ask in your own words').pressSequentially('Something with oats')
  await sheet.getByRole('button', { name: 'Show suggestions' }).click()
  await consent(page)
  await expect(sheet.getByTestId('whatfits-list').locator(':scope > li')).toHaveCount(2)
  await closeSheet(page)
  await expect(sheet).toHaveCount(0)
  // Another provider: the consent is gone
  await tab(page, 'More')
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await page.getByRole('radio', { name: 'OpenAI' }).click()
  await enterKey(page, 'sk-openai-test-9876')
  // The sheet still shows the old suggestions; asking for others first asks again what leaves the device
  sheet = await openWhatFits(page)
  await expect(sheet.getByTestId('whatfits-list').locator(':scope > li')).toHaveCount(2)
  await sheet.getByRole('button', { name: 'Other suggestions' }).click()
  await expect(page.getByRole('dialog', { name: 'What leaves this device' })).toBeVisible()
  await expect(sheet.getByRole('alert')).toHaveCount(0)
  expect(calls).toBe(1)
})

/** A device from before several models: one legacy `settings.ai.model`, no `models`; opens More → AI assistant. */
async function legacyModel(page: Page) {
  await page.clock.setFixedTime(MIDWEEK)
  await page.goto('./')
  const s = syntheticState(MIDWEEK)
  ;(s.state.settings as Record<string, unknown>).ai = { enabled: true, model: 'legacy/one' }
  await writeState(page, s)
  await page.reload()
  await expect(page.locator('nav')).toBeVisible()
  await tab(page, 'More')
  await page.getByRole('button', { name: /^AI assistant/ }).click()
  await expect(page.getByLabel('Name of legacy/one')).toHaveValue('legacy/one')
}

test('models: on a device with the old single model the first rename, assignment and removal take effect', async ({ page }) => {
  // Rename as the first change
  await legacyModel(page)
  const name = page.getByLabel('Name of legacy/one')
  await name.clear()
  await name.pressSequentially('Old one')
  await name.press('Enter')
  await expect(page.getByTestId('ai-assign-label').locator('option', { hasText: 'Old one' })).toHaveCount(1)
  await expect(page.getByTestId('ai-assign-label')).not.toHaveValue('')
  // Assignment as the first change
  await legacyModel(page)
  await page.getByTestId('ai-assign-speech').selectOption({ label: 'legacy/one' })
  await expect(page.getByTestId('ai-assign-speech')).not.toHaveValue('')
  await expect(page.getByTestId('ai-assign-label')).not.toHaveValue('')
  // Removal as the first change
  await legacyModel(page)
  await page.getByRole('button', { name: 'Remove legacy/one' }).click()
  await expect(page.getByLabel('Name of legacy/one')).toHaveCount(0)
})

test('describe: online look-ups ask for five results, at most two at a time, and keep the order', async ({ page }) => {
  await seedFoods(page)
  const names = ['Quarkus', 'Wolkenbrot', 'Mondkuchen', 'Sternfrucht', 'Nebelsaft', 'Regensuppe']
  await page.route('**/chat/completions', (route) =>
    answer({ hourHint: null, items: names.map((name) => ({ name, quantity: 100, unit: 'g', alternatives: [] })) })(route),
  )
  const sizes: string[] = []
  let inFlight = 0
  let most = 0
  await page.route('**/cgi/search.pl**', async (route) => {
    const url = new URL(route.request().url())
    sizes.push(url.searchParams.get('page_size') ?? '')
    inFlight++
    most = Math.max(most, inFlight)
    await new Promise((r) => setTimeout(r, 400))
    inFlight--
    const q = url.searchParams.get('search_terms') ?? ''
    const products = [offProduct(`9${sizes.length}`, `${q} Online`, 100, 5, 10, 3)]
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ count: 1, products }) })
  })
  await enableAi(page)
  await tab(page, 'Journal')
  await page.getByLabel('Log food at 18:00').click()
  const dlg = page.getByRole('dialog', { name: 'Log food' })
  await dlg.getByRole('button', { name: 'Describe what you ate' }).click()
  await dlg.getByLabel('What did you eat?').pressSequentially(names.join(', '))
  await dlg.getByRole('button', { name: 'Make a suggestion' }).click()
  await consent(page)
  const lines = dlg.getByTestId('describe-review').locator(':scope > li')
  await expect(lines).toHaveCount(6)
  // The first five lines offer their online hit, in the order of the text; the sixth was not looked up
  for (const [i, n] of names.slice(0, 5).entries()) await expect(lines.nth(i)).toContainText(`${n} Online`)
  await expect(lines.nth(5)).toContainText('Not found: Regensuppe')
  expect(sizes).toEqual(['5', '5', '5', '5', '5'])
  expect(most).toBe(2)
})
