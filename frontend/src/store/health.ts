import type { HealthWorkout } from '../lib/healthWorkouts'
import { addDays, todayISO } from '../lib/dates'
import { assertImportSize, parseHealthCsv, type HealthChanges, type HealthInput } from '../lib/healthImport'
import { isNative } from '../platform'
import { useStore } from './useStore'
import { useUI } from './useUI'
import { t, tn } from '../i18n'

/**
 * Health Connect (Android app only): reads steps, weight, body fat and workouts (openGym writes its trainings
 * there, so they arrive here without any export — lib/healthWorkouts). This module only reads;
 * writing daily nutrition totals back is a separate opt-in (More → Health Connect, store/healthWrite.ts).
 * Runs at start and whenever the app comes back to the foreground; your own values are never
 * overwritten (see lib/healthImport).
 */
const READ = ['steps', 'weight', 'bodyFat', 'workouts'] as const
const MAX_WORKOUT_PAGES = 10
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
  // Energy eaten: a separate permission and off by default (most people log their food here). Days you logged
  // yourself keep their own totals (lib/healthImport); an imported day is never written back (lib/healthWrite),
  // so the two directions cannot feed each other.
  if (settings.healthReadNutrition) {
    try {
      const cal = await Health.queryAggregated({ dataType: 'dietaryEnergyConsumed', startDate, endDate, bucket: 'day', aggregation: 'sum' })
      input.calories = cal.samples.map((s) => ({ date: todayISO(new Date(s.startDate)), kcal: s.value }))
    } catch {
      /* no nutrition read permission */
    }
  }
  const changes = applyHealthInput(input, { remember: true })
  // Workouts: a separate permission (older connections may not have it) — a refusal just skips them.
  try {
    changes.workouts = useStore.getState().mergeHealthWorkouts(await readWorkouts(startDate, endDate), { from: addDays(today, -days), to: today }).days
  } catch {
    /* no workout permission */
  }
  return changes
}

async function readWorkouts(startDate: string, endDate: string): Promise<HealthWorkout[]> {
  const { Health } = await plugin()
  const out: HealthWorkout[] = []
  let anchor: string | undefined
  for (let page = 0; page < MAX_WORKOUT_PAGES; page++) {
    const r = await Health.queryWorkouts({ startDate, endDate, limit: 100, ascending: true, ...(anchor ? { anchor } : {}) })
    for (const w of r.workouts)
      out.push({
        start: w.startDate,
        end: w.endDate,
        durationSeconds: w.duration,
        kind: w.workoutType,
        energyKcal: w.totalEnergyBurned ?? null,
        id: w.platformId,
      })
    anchor = r.anchor ?? undefined
    if (!anchor || !r.workouts.length) break
  }
  return out
}

/** Whether Health Connect lets openMacro read workouts (connections made before workouts were added may not). */
export async function workoutsAllowed(): Promise<boolean> {
  if (!isNative()) return false
  const { Health } = await plugin()
  const status = await Health.checkAuthorization({ read: ['workouts'] })
  return status.readAuthorized.includes('workouts')
}

/** Asks for the nutrition read permission and imports the energy of the last year (false = not granted). */
export async function enableNutritionRead(): Promise<boolean> {
  const { Health } = await plugin()
  const status = await Health.requestAuthorization({ read: ['dietaryEnergyConsumed'], requestHistoryAccess: true })
  if (!status.readAuthorized.includes('dietaryEnergyConsumed')) return false
  useStore.getState().updateSettings({ healthReadNutrition: true })
  await syncHealth({ days: FIRST_IMPORT_DAYS })
  return true
}

export function disableNutritionRead() {
  useStore.getState().updateSettings({ healthReadNutrition: false })
}

/** Asks for the workout permission and imports the workouts of the last year. */
export async function allowWorkouts(): Promise<boolean> {
  const { Health } = await plugin()
  const status = await Health.requestAuthorization({ read: ['workouts'], requestHistoryAccess: true })
  if (!status.readAuthorized.includes('workouts')) return false
  await syncHealth({ days: FIRST_IMPORT_DAYS })
  return true
}

/** Merges health data (Health Connect or a CSV file) into the store. */
export function applyHealthInput(input: HealthInput, { remember = false } = {}): HealthChanges {
  const changes = useStore.getState().mergeHealth(input)
  if (remember) useStore.getState().updateSettings({ healthLastSyncAt: Date.now() })
  return changes
}

export async function importHealthCsv(file: File): Promise<HealthChanges> {
  assertImportSize(file)
  return applyHealthInput(parseHealthCsv(await file.text()))
}

export const describeChanges = (c: HealthChanges) => {
  const parts = [
    c.weights && tn(c.weights, '{n} weigh-in', '{n} weigh-ins'),
    c.steps && tn(c.steps, '{n} step day', '{n} step days'),
    c.bodyFat && tn(c.bodyFat, '{n} body-fat value', '{n} body-fat values'),
    c.calories && tn(c.calories, '{n} nutrition day', '{n} nutrition days'),
    c.workouts && tn(c.workouts, '{n} workout day', '{n} workout days'),
  ].filter(Boolean)
  const kept = c.skippedManual ? ` · ${tn(c.skippedManual, '{n} of your own values kept', '{n} of your own values kept')}` : ''
  return (parts.length ? t('Imported {items}', { items: parts.join(', ') }) : t('Already up to date')) + kept
}

/**
 * Start + every return to the foreground (Android app only). Always silent: the result goes to the status
 * line at the top of More (useUI.healthStatus), never a toast — the app opens without interruptions.
 */
export async function installHealthSync() {
  if (!isNative()) return
  const run = async () => {
    try {
      const c = await syncHealth()
      if (!c) return
      const prev = useUI.getState().healthStatus
      const imported = c.weights + c.steps + c.bodyFat + c.calories + (c.workouts ?? 0) > 0
      // Keep the last real import in view; "already up to date" alone would hide what came in this morning.
      useUI.getState().set({ healthStatus: { ok: true, text: imported ? describeChanges(c) : prev?.ok ? prev.text : null } })
    } catch {
      useUI.getState().set({ healthStatus: { ok: false, text: null } })
    }
  }
  void run()
  const { App } = await import('@capacitor/app')
  await App.addListener('resume', () => void run())
}
