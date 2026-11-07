import { addDays, todayISO } from '../lib/dates'
import { mergeHealthData, parseHealthCsv, type HealthChanges, type HealthInput } from '../lib/healthImport'
import { isNative } from '../platform'
import { useStore } from './useStore'
import { useUI } from './useUI'
import { t, tn } from '../i18n'

/**
 * Health Connect (Android app only): reads steps, weight and body fat. This module only reads;
 * writing daily nutrition totals back is a separate opt-in (More → Health Connect, store/healthWrite.ts).
 * Runs at start and whenever the app comes back to the foreground; your own values are never
 * overwritten (see lib/healthImport).
 */
const READ = ['steps', 'weight', 'bodyFat'] as const
const FIRST_IMPORT_DAYS = 365
const REGULAR_DAYS = 30

// Returns the module, not the plugin object: a Capacitor plugin returned from an async function is treated as a
// thenable, and its missing .then() rejects ("Health.then() is not implemented on android").
const plugin = () => import('@capgo/capacitor-health')

export async function healthAvailability(): Promise<{ available: boolean; reason?: string }> {
  if (!isNative()) return { available: false, reason: t('Health Connect is only available in the Android app.') }
  try {
    return await (await plugin()).Health.isAvailable()
  } catch (e) {
    return { available: false, reason: e instanceof Error ? e.message : String(e) }
  }
}

/** Asks for read access (Health Connect's own permission sheet) and runs the first import. */
export async function connectHealth(): Promise<{ granted: string[]; changes?: HealthChanges | null }> {
  const { Health } = await plugin()
  const status = await Health.requestAuthorization({ read: [...READ], requestHistoryAccess: true })
  const granted = status.readAuthorized.filter((t) => (READ as readonly string[]).includes(t))
  if (!granted.length) return { granted }
  useStore.getState().updateSettings({ healthEnabled: true })
  const changes = await syncHealth({ days: FIRST_IMPORT_DAYS })
  return { granted, changes }
}

export function disconnectHealth() {
  useStore.getState().updateSettings({ healthEnabled: false, healthLastSyncAt: undefined })
}

/** Reads the last `days` days from Health Connect and merges them in. */
export async function syncHealth({ days = REGULAR_DAYS } = {}): Promise<HealthChanges | null> {
  const { settings, initialized } = useStore.getState()
  if (!isNative() || !settings.healthEnabled || !initialized) return null
  const { Health } = await plugin()
  const today = todayISO()
  const startDate = new Date(`${addDays(today, -days)}T00:00:00`).toISOString()
  const endDate = new Date().toISOString()
  const input: HealthInput = {}
  const [steps, weights, fat] = await Promise.allSettled([
    Health.queryAggregated({ dataType: 'steps', startDate, endDate, bucket: 'day', aggregation: 'sum' }),
    Health.readSamples({ dataType: 'weight', startDate, endDate, limit: 5000, ascending: true }),
    Health.readSamples({ dataType: 'bodyFat', startDate, endDate, limit: 5000, ascending: true }),
  ])
  if (steps.status === 'fulfilled') input.steps = steps.value.samples.map((s) => ({ date: todayISO(new Date(s.startDate)), count: s.value }))
  if (weights.status === 'fulfilled') input.weights = weights.value.samples.map((s) => ({ time: s.startDate, kg: s.value }))
  if (fat.status === 'fulfilled') input.bodyFat = fat.value.samples.map((s) => ({ time: s.startDate, percent: s.value }))
  return applyHealthInput(input, { remember: true })
}

/** Merges health data (Health Connect or a CSV file) into the store. */
export function applyHealthInput(input: HealthInput, { remember = false } = {}): HealthChanges {
  let changes: HealthChanges = { weights: 0, steps: 0, bodyFat: 0, skippedManual: 0 }
  useStore.setState((s) => {
    const r = mergeHealthData(s, input)
    changes = r.changes
    return r.data === s ? {} : r.data
  })
  if (remember) useStore.getState().updateSettings({ healthLastSyncAt: Date.now() })
  return changes
}

export async function importHealthCsv(file: File): Promise<HealthChanges> {
  return applyHealthInput(parseHealthCsv(await file.text()))
}

export const describeChanges = (c: HealthChanges) => {
  const parts = [
    c.weights && tn(c.weights, '{n} weigh-in', '{n} weigh-ins'),
    c.steps && tn(c.steps, '{n} step day', '{n} step days'),
    c.bodyFat && tn(c.bodyFat, '{n} body-fat value', '{n} body-fat values'),
  ].filter(Boolean)
  const kept = c.skippedManual ? ` · ${tn(c.skippedManual, '{n} of your own values kept', '{n} of your own values kept')}` : ''
  return (parts.length ? t('Imported {items}', { items: parts.join(', ') }) : t('Already up to date')) + kept
}

/** Start + every return to the foreground (Android app only). Quiet unless something was imported. */
export async function installHealthSync() {
  if (!isNative()) return
  const run = async () => {
    try {
      const c = await syncHealth()
      if (c && c.weights + c.steps + c.bodyFat > 0) useUI.getState().showToast(`Health Connect: ${describeChanges(c).toLowerCase()}`)
    } catch {
      /* permission revoked or Health Connect unavailable — the settings page shows the state */
    }
  }
  void run()
  const { App } = await import('@capacitor/app')
  await App.addListener('resume', () => void run())
}
