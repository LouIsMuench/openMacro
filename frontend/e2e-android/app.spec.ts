import { _android as android, type AndroidDevice, expect, type Page, test as base } from '@playwright/test'
import { syntheticState } from '../e2e/fixtures'

/** The test build's package (build type debug, see android/app/build.gradle) — never the real app. */
const PKG = process.env.OPENMACRO_TEST_PKG ?? 'io.github.louismuench.openmacro.test'
const ACTIVITY = `${PKG}/io.github.louismuench.openmacro.MainActivity`

/**
 * Errors that are not app bugs: no network on the emulator, Open Food Facts, and the Filesystem plugin's
 * own log line when Documents/openMacro does not exist yet (listLocalBackups treats that as "no backups").
 */
const IGNORED = /Failed to load resource|net::ERR_|openfoodfacts|OS-PLUG-FILE-0008/i

type Fixtures = { device: AndroidDevice; app: Page }

const test = base.extend<Fixtures, { deviceW: AndroidDevice }>({
  deviceW: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the fixture's dependencies from this pattern
    async ({}, use) => {
      // adb server on this machine, or on the Docker host (scripts/test-apk.sh sets ADB_HOST).
      const devices = await android.devices({ host: process.env.ADB_HOST, port: process.env.ADB_PORT ? Number(process.env.ADB_PORT) : undefined })
      if (!devices.length) throw new Error('No Android device: start an emulator or connect a phone with USB debugging.')
      const device = devices[0]
      // Warm-up: the very first app and WebView start on a cold emulator can take minutes; do it once here so the
      // tests' own timeouts measure the app, not the emulator.
      await device.shell(`am start -W -n ${ACTIVITY}`)
      await (await device.webView({ pkg: PKG })).page()
      await use(device)
      await device.close()
    },
    { scope: 'worker', timeout: 300_000 },
  ],
  device: async ({ deviceW }, use) => use(deviceW),
  /** A fresh app (data cleared), started and its WebView page; fails on any JS error or logged app error. */
  app: async ({ device }, use) => {
    await device.shell(`pm clear ${PKG}`)
    await device.shell(`am start -W -n ${ACTIVITY}`)
    const page = await (await device.webView({ pkg: PKG })).page()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error' && !IGNORED.test(m.text())) errors.push(`console: ${m.text()}`)
    })
    await page.waitForLoadState('domcontentloaded')
    // Content-Security-Policy (meta tag of the native build, vite.config.ts): every violation fails the test.
    // The init script covers reloads (seed); the evaluate covers the page that is already open.
    await page.addInitScript(watchCsp)
    await page.evaluate(watchCsp)
    await use(page)
    const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
    // The app's own error log (unhandled rejections from native plugins land here, e.g. "X.then() is not implemented").
    const logged = await readErrorLog(page).catch(() => [] as string[])
    const all = [...errors, ...csp.map((v) => `csp: ${v}`), ...logged.filter((m) => !IGNORED.test(m))]
    expect(all, all.join('\n')).toEqual([])
  },
})

/** Collects CSP violations of the current document in window.__csp (once per document). */
function watchCsp() {
  const w = window as unknown as { __csp?: string[] }
  if (w.__csp) return
  w.__csp = []
  document.addEventListener('securitypolicyviolation', (e) => w.__csp?.push(`${e.violatedDirective} ${e.blockedURI}`))
}

async function readErrorLog(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const open = indexedDB.open('keyval-store')
        open.onerror = () => resolve([])
        open.onsuccess = () => {
          const db = open.result
          if (!db.objectStoreNames.contains('keyval')) return resolve([])
          const req = db.transaction('keyval').objectStore('keyval').get('openmacro_errors_v1')
          req.onsuccess = () => resolve(((req.result as { message?: string; kind?: string }[] | undefined) ?? []).map((e) => `${e.kind}: ${e.message}`))
          req.onerror = () => resolve([])
        }
      }),
  )
}

/** Writes 90 days of synthetic history into the app's store and reloads (same data as the browser tests). */
async function seed(page: Page) {
  await page.evaluate(async (payload) => {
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
  }, JSON.stringify(englishState()))
  await page.reload()
  await expect(page.locator('nav')).toBeVisible()
}

/** The synthetic state, with the app language pinned to English (a phone in German would otherwise switch it). */
function englishState() {
  // The persisted envelope: { state: { …, settings }, version }.
  const persisted = syntheticState()
  ;(persisted.state.settings as Record<string, unknown>).language = 'en'
  return persisted
}

const tab = (page: Page, name: string) => page.locator('nav button', { hasText: name }).click()
/** The "+" beside the tab capsule (components/TabBar.tsx): "Log food", or "Log food, plate: n" with a filled plate. */
const plusButton = (page: Page) => page.locator('nav').getByRole('button', { name: /^Log food/ })
/** The hardware / gesture back button of Android. */
const pressBack = (device: AndroidDevice) => device.shell('input keyevent KEYCODE_BACK')

test('a fresh install starts in onboarding as a native app', async ({ app }) => {
  await expect(app.getByRole('heading').first()).toBeVisible()
  expect(await app.evaluate(() => (window as unknown as { Capacitor?: { isNativePlatform(): boolean } }).Capacitor?.isNativePlatform())).toBe(true)
})

test('every tab and settings page, with native plugins (Health Connect, reminders, widget, system bars)', async ({ app }) => {
  await seed(app)
  for (const name of ['Overview', 'Journal', 'Plan', 'More']) {
    await tab(app, name)
    await expect(app.locator('main')).toBeVisible()
  }
  // Health Connect and reminders call their native plugins as soon as the pages open.
  for (const page of ['Health Connect', 'Reminders', 'Backup', 'Device & Data']) {
    await app.getByRole('button', { name: new RegExp(`^${page}`) }).click()
    await expect(app.locator('header h1')).toHaveText(page)
    await app.getByRole('button', { name: 'Back', exact: true }).click()
  }
  // Theme change → native system bars (Appearance page: preview tiles, a tap applies at once)
  await app.getByRole('button', { name: /^Appearance/ }).click()
  await app.getByRole('radio', { name: 'Light', exact: true }).click()
  await app.getByRole('radio', { name: 'Navy', exact: true }).click()
  await app.getByRole('button', { name: 'Back', exact: true }).click()

  // Logging updates the home-screen widget (native WidgetBridge)
  await plusButton(app).click()
  await app.getByRole('dialog').getByRole('button', { name: 'Quick entry' }).click()
  await app.getByRole('dialog').getByText('Protein (g)').locator('..').locator('input').fill('30')
  await app
    .getByRole('dialog')
    .getByRole('button', { name: /^Log · \d\d:00$/ })
    .click()
  await expect(app.getByText('Quick Add').first()).toBeVisible()
  await app.waitForTimeout(2500) // the widget update runs 2 s after a change
})

test('the Android back button closes sheets and pages before leaving', async ({ app, device }) => {
  await seed(app)
  await tab(app, 'Overview')
  await app.getByRole('button', { name: /^Expenditure .*Last 7 days/ }).click()
  await expect(app.getByTestId('detail-layer')).toBeVisible()
  await pressBack(device)
  await expect(app.getByTestId('detail-layer')).toHaveCount(0)

  await plusButton(app).click()
  await expect(app.getByRole('dialog')).toBeVisible()
  // The logger may put the cursor in its search field; on Android the first BACK then closes the soft
  // keyboard instead of the app's layer. Give the focus back so this tests the app, not the keyboard.
  await app.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await pressBack(device)
  await expect(app.getByRole('dialog')).toHaveCount(0)
})

test('going to the background and back resumes cleanly (health sync, widget, reminders on resume)', async ({ app, device }) => {
  await seed(app)
  await device.shell('input keyevent KEYCODE_HOME')
  await app.waitForTimeout(1000)
  await device.shell(`am start -W -n ${ACTIVITY}`)
  await expect(app.locator('nav')).toBeVisible()
  await tab(app, 'Journal')
  await expect(app.locator('main')).toBeVisible()
})

test('app shortcut links (openmacro://log/…) open the food search', async ({ app, device }) => {
  await seed(app)
  await device.shell(`am start -W -a android.intent.action.VIEW -d openmacro://log/search ${PKG}`)
  await expect(app.getByRole('dialog').locator('input[type=search]')).toBeVisible()
})
