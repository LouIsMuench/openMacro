import { applyDailyWeight, setOwnWeight, type DailyWeight } from './weighIns'
import { hasValidCalories } from './cleaning'
import { computeCoachedTargets, initialExpenditure, type ActivityLevel, type MacroTargets, type Sex } from './coachedProgram'
import { dateRange } from './dates'
import { computeExpenditure, type ExpenditureParams } from './expenditure'
import type { DayLog, FoodItem, FoodLogEntry, ImportedDataset, ISODate, SavedMeal } from './types'
import type { ReminderSettings } from './reminders'
import { computeTrendWeight } from './weightTrend'
import type { DietBreak, ProgramSettings } from './program'
import type { CustomColors, ThemeChoice } from './theme'
import type { AiFeature, AiModelEntry } from './ai/models'
import type { UnitSystem } from './units'
import type { ManualTargets } from './coachedProgram'
import type { DismissedActions } from './nextActions'
import type { OverviewLayout } from './overviewLayout'

/**
 * Pure, framework-free application state model. The Zustand store (src/store/useStore.ts) only wires
 * these functions to persistence; everything here is unit-testable without a browser.
 */

export const SCHEMA_VERSION = 4

export type SyncMode = 'local' | 'server'

export interface Profile {
  sex: Sex
  ageYears: number
  heightCm: number
  activity: ActivityLevel
}

export interface Settings {
  syncMode: SyncMode
  /** Base URL of the sync API, e.g. `/api` (Docker) or `http://raspberrypi:8787/api`. */
  serverUrl: string
  syncToken: string
  goalRatePctPerWeek: number
  proteinGPerKg: number
  fatCalorieShare: number
  algorithm: Partial<ExpenditureParams>
  /** Sex used for nutrient reference values when no profile exists (e.g. after a file import). */
  referenceSex?: Sex
  /** Device-local: last JSON backup exported from this device (ms epoch). */
  lastBackupAt?: number
  /** Device-local: backup reminder hidden until (ms epoch). */
  backupReminderSnoozedUntil?: number
  /** Device-local: name of the folder for automatic backups (desktop browsers) and the last run. */
  autoBackupFolder?: string
  autoBackupLastAt?: number
  /** Device-local: show every hour in the food log (no folding of empty runs). */
  showAllHours?: boolean
  /** Device-local: protein, fat and carbs stay pinned in the journal header with the energy line. */
  pinMacros?: boolean
  /** Energy unit for display and input (data stays in kcal). */
  energyUnit?: 'kcal' | 'kJ'
  /** Day value from several weigh-ins: first of the day (default), average or last (lib/weighIns). */
  weightDaily?: DailyWeight
  /** Body weight in lb and height in feet + inches instead of kg / cm (data stays metric). */
  unitSystem?: UnitSystem
  /** Optional water tracking and its daily goal (ml). */
  waterEnabled?: boolean
  waterGoalMl?: number
  /** Manual targets (instead of the coached program): kcal, protein and fat set by you; carbs fill the rest. */
  manualTargets?: ManualTargets
  /** Custom program: extra kcal on some weekdays, same weekly total (Phase 5.4; absent = uniform). */
  program?: ProgramSettings
  /** Weekday of the weekly check-in (0 = Monday … 6 = Sunday); absent = every 7 days after the last one. */
  checkInWeekday?: number
  /** Diet break in progress: maintenance until `until`, then `resumeRate`. */
  dietBreak?: DietBreak
  /** Order and visibility of the Overview's sections and cards (synced; absent = default, lib/overviewLayout). */
  overviewLayout?: OverviewLayout
  /** Monday of the last weekly report the user dismissed (synced). */
  weeklyReportSeen?: string
  /** Device-local: Health Connect import on (Android app) and the last import. */
  healthEnabled?: boolean
  healthLastSyncAt?: number
  /** Device-local: colour theme (default: follows the system). */
  theme?: ThemeChoice
  /** Device-local: own action and macro colours per theme (More → Appearance; absent = the theme's colours). */
  colors?: CustomColors
  /** Device-local: write daily nutrition totals to Health Connect, and what was last written (date → fingerprint). */
  /** Device-local: also import the energy eaten from Health Connect (off; for people who log food elsewhere). */
  healthReadNutrition?: boolean
  healthWriteNutrition?: boolean
  healthWrittenMemo?: Record<string, string>
  /** Device-local: UI language (default: the browser language). */
  language?: 'en' | 'de'
  /** Device-local: "Up next" lines ticked off / swiped away today (lib/nextActions). */
  dismissedActions?: DismissedActions
  /** Device-local: amounts typed on the in-app numpad (default on touch devices) or the system keyboard. */
  keyboard?: 'app' | 'system'
  /** Device-local: reminder times (Android app). */
  reminders?: ReminderSettings
  /** Device-local: a barcode hit goes straight onto the plate and the scanner keeps running (default off). */
  scanToPlate?: boolean
  /** Device-local: search Open Food Facts by itself when the catalog finds nothing (default off). */
  autoOnlineSearch?: boolean
  /** Device-local: optional AI module (off when absent). The API key is never here (platform/secrets.ts). */
  ai?: AiSettings
}

/** Optional AI module: OpenAI-compatible provider, model, route (direct or via the own server), consent, speech. */
export interface AiSettings {
  enabled: boolean
  baseUrl?: string
  /** Legacy single model; migrated to `models` + `assign` (lib/ai/models.ts). */
  model?: string
  /** Saved models (one provider, one key) and the model per feature (id of an entry). */
  models?: AiModelEntry[]
  assign?: Partial<Record<AiFeature, string>>
  route?: 'direct' | 'server'
  /** When "What leaves this device" was accepted (ms epoch); absent = ask before the first request. */
  consentAt?: number
  speech?: boolean
}

/** One weight goal phase (Strategy → Goal history). The open goal has `end: null`. */
export interface GoalEntry {
  start: ISODate
  end: ISODate | null
  startWeight: number
  endWeight?: number
  /** % body weight per week (negative = loss). */
  rate: number
  goalWeight: number | null
}

/** One weekly check-in (Strategy → Check-in history), oldest first. One record per day. */
export interface CheckInRecord {
  date: ISODate
  /** Targets before / after the check-in (`before` null for the first one). */
  before: Pick<MacroTargets, 'kcal' | 'proteinG' | 'fatG' | 'carbsG'> | null
  after: Pick<MacroTargets, 'kcal' | 'proteinG' | 'fatG' | 'carbsG'>
  /** Basis of the previous targets (when known) and of the new ones. */
  prevBasis: { tdee?: number; trendWeight?: number; goalRate?: number } | null
  basis: { tdee: number; trendWeight: number; goalRate: number }
}

export type DataSource = 'onboarding' | 'file-import' | 'dev-seed' | 'backup' | 'server'

/** Everything that is persisted to IndexedDB and (in server mode) synced. */
export interface AppData {
  schemaVersion: typeof SCHEMA_VERSION
  /** False until onboarding, an import or a dev seed populated the store. */
  initialized: boolean
  source: DataSource | null
  profile: Profile | null
  /** First day of the contiguous tracking grid. */
  startDate: ISODate | null
  /** Expenditure on `startDate` (Mifflin-St Jeor or carried over from an import). */
  initialTdee: number | null
  /** Trend weight carried over from an import; `null` = cold start from the first weigh-in. */
  initialTrendWeight: number | null
  days: Record<ISODate, DayLog>
  foodLogs: FoodLogEntry[]
  foods: FoodItem[]
  /** Saved meals (since schema v2). */
  meals: SavedMeal[]
  /** Targets confirmed by the last weekly check-in. */
  targets: (MacroTargets & { setOn: ISODate; basisTdee?: number; basisTrendWeight?: number; basisGoalRate?: number }) | null
  /** Check-in history (since schema v3). */
  checkIns: CheckInRecord[]
  /** Goal phases, oldest first. */
  goals: GoalEntry[]
  settings: Settings
  /**
   * When entries, foods and meals were deleted (id → ms), so a deletion also holds on a device that syncs
   * for the first time or lost its last synced state (lib/syncMerge). Kept a year; re-adding (undo) clears it.
   */
  deleted?: DeletionMarks
  /** ms epoch of the last local mutation — last-writer-wins key for server sync. */
  updatedAt: number
}

export type DeletionKind = 'foodLogs' | 'foods' | 'meals'
export type DeletionMarks = Partial<Record<DeletionKind, Record<string, number>>>

/** Device-local settings that must never travel to the sync server. */
export const DEVICE_LOCAL_SETTINGS = [
  'syncMode',
  'serverUrl',
  'syncToken',
  'lastBackupAt',
  'backupReminderSnoozedUntil',
  'autoBackupFolder',
  'autoBackupLastAt',
  'healthEnabled',
  'healthLastSyncAt',
  'reminders',
  'language',
  'theme',
  'colors',
  'healthReadNutrition',
  'healthWriteNutrition',
  'healthWrittenMemo',
  'showAllHours',
  'pinMacros',
  'keyboard',
  'dismissedActions',
  'scanToPlate',
  'autoOnlineSearch',
  'ai',
] as const satisfies readonly (keyof Settings)[]

export const DEFAULT_SETTINGS: Settings = {
  syncMode: 'local',
  serverUrl: '/api',
  syncToken: '',
  goalRatePctPerWeek: 0,
  proteinGPerKg: 2.2,
  fatCalorieShare: 0.25,
  algorithm: {},
}

export function createEmptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    initialized: false,
    source: null,
    profile: null,
    startDate: null,
    initialTdee: null,
    initialTrendWeight: null,
    days: {},
    foodLogs: [],
    foods: [],
    meals: [],
    targets: null,
    goals: [],
    checkIns: [],
    settings: { ...DEFAULT_SETTINGS },
    updatedAt: 0,
  }
}

export function emptyDay(date: ISODate): DayLog {
  return { date, scaleWeight: null, steps: null, calories: null, protein: null, carbs: null, fat: null, isPartial: false }
}

// ---------------------------------------------------------------- initialization paths

export interface OnboardingInput extends Profile {
  weightKg: number
  goalRatePctPerWeek: number
  date: ISODate
}

/** Path 1: fresh onboarding with a Mifflin-St Jeor start expenditure. */
export function initFromOnboarding(base: AppData, input: OnboardingInput, now = Date.now()): AppData {
  const { weightKg, goalRatePctPerWeek, date, ...profile } = input
  const initialTdee = initialExpenditure({ ...profile, weightKg })
  const settings = { ...base.settings, goalRatePctPerWeek }
  return {
    ...base,
    initialized: true,
    source: 'onboarding',
    profile,
    startDate: date,
    initialTdee,
    initialTrendWeight: null,
    days: { [date]: { ...emptyDay(date), scaleWeight: weightKg } },
    foodLogs: [],
    foods: [],
    targets: {
      ...computeCoachedTargets({
        currentBaseTdee: initialTdee,
        currentTrendWeight: weightKg,
        goalRatePctPerWeek,
        proteinGPerKg: settings.proteinGPerKg,
        fatCalorieShare: settings.fatCalorieShare,
      }),
      setOn: date,
      basisTdee: initialTdee,
      basisTrendWeight: weightKg,
      basisGoalRate: goalRatePctPerWeek,
    },
    goals: [{ start: date, end: null, startWeight: weightKg, rate: goalRatePctPerWeek, goalWeight: null }],
    settings,
    updatedAt: now,
  }
}

/** Fallback start expenditure when an import has no Expenditure sheet: mean of the first 14 logged days. */
export function estimateInitialTdee(days: DayLog[]): number {
  const cals = days
    .filter(hasValidCalories)
    .slice(0, 14)
    .map((d) => d.calories!)
  return cals.length ? Math.round(cals.reduce((a, b) => a + b, 0) / cals.length) : 2500
}

/**
 * Paths 2 & 3: file import (browser) or local dev seed. Replaces all tracked data but keeps
 * profile and settings, so it works both for first launch and for a re-import from Settings.
 */
export function initFromDataset(base: AppData, ds: ImportedDataset, source: DataSource, now = Date.now()): AppData {
  const first = ds.days[0]
  return {
    ...base,
    initialized: true,
    source,
    startDate: ds.meta.startDate,
    initialTdee: first?.mfExpenditure ?? estimateInitialTdee(ds.days),
    initialTrendWeight: first?.mfTrendWeight ?? null,
    days: Object.fromEntries(ds.days.map((d) => [d.date, d])),
    foodLogs: normalizeEntryTimes(ds.foodLogs),
    foods: ds.foods,
    updatedAt: now,
  }
}

// ---------------------------------------------------------------- mutations

export function upsertDay(data: AppData, date: ISODate, patch: Partial<Omit<DayLog, 'date'>>, now = Date.now()): AppData {
  const prev = data.days[date] ?? emptyDay(date)
  let day: DayLog = { ...prev, ...patch, date }
  // A day with several weigh-ins: a typed weight becomes your own reading (lib/weighIns), which also sets the
  // weight's import marker; the readings from imports stay for reference.
  const readingsDay = 'scaleWeight' in patch && !('weighIns' in patch) && !!prev.weighIns?.length
  if (readingsDay) {
    const { scaleWeight, ...rest } = patch
    day = setOwnWeight({ ...prev, ...rest, date }, scaleWeight ?? null, data.settings?.weightDaily)
  }
  // A manual change of a health-imported value makes it yours (later imports leave it alone).
  if (day.sources && !('sources' in patch)) {
    const sources = { ...day.sources }
    for (const k of ['scaleWeight', 'fatPercent', 'steps', 'calories'] as const) if (k in patch && !(k === 'scaleWeight' && readingsDay)) delete sources[k]
    if (Object.keys(sources).length) day.sources = sources
    else delete day.sources
  }
  // A note measures nothing: written on a day before the start, it must not move the start of trend and expenditure.
  const onlyNote = Object.keys(patch).every((k) => k === 'note')
  const startDate = !data.startDate || (date < data.startDate && !onlyNote) ? date : data.startDate
  return { ...data, startDate, days: { ...data.days, [date]: day }, updatedAt: now }
}

/**
 * Applies a settings patch. Device-local keys (sync mode/URL/token …) are never synced, so they do not bump
 * `updatedAt`: otherwise switching a second device to server mode would make it "newer" and overwrite the server.
 * Another daily-value choice re-picks every day with several weigh-ins (lib/weighIns).
 */
export function applySettings(data: AppData, patch: Partial<Settings>, now = Date.now()): AppData {
  const syncedChange = Object.keys(patch).some((k) => !(DEVICE_LOCAL_SETTINGS as readonly string[]).includes(k))
  const days = patch.weightDaily && patch.weightDaily !== data.settings.weightDaily ? applyDailyWeight(data.days, patch.weightDaily) : data.days
  return { ...data, settings: { ...data.settings, ...patch }, days, ...(syncedChange ? { updatedAt: now } : {}) }
}

// ---------------------------------------------------------------- derived values

/** Contiguous daily grid from `startDate` to `end` (inclusive), filling unrecorded days. */
export function buildDayGrid(data: Pick<AppData, 'days' | 'startDate'>, end: ISODate): DayLog[] {
  if (!data.startDate || end < data.startDate) return []
  return dateRange(data.startDate, end).map((d) => data.days[d] ?? emptyDay(d))
}

export interface DerivedSeries {
  grid: DayLog[]
  trendWeight: (number | null)[]
  baseTdee: number[]
  stepInformedTdee: number[]
  /** Expenditure updated (true) or held (false) per day. */
  updated: boolean[]
  /** Unsmoothed window estimate per update day (for the uncertainty band). */
  raw: (number | null)[]
}

/** Runs the weight-trend and expenditure engines over the stored data. */
export function deriveSeries(data: AppData, end: ISODate): DerivedSeries {
  const grid = buildDayGrid(data, end)
  const trendWeight = computeTrendWeight(
    grid.map((d) => d.scaleWeight),
    { initialTrend: data.initialTrendWeight },
  )
  if (!grid.length || data.initialTdee == null) return { grid, trendWeight, baseTdee: [], stepInformedTdee: [], updated: [], raw: [] }
  const { baseTdee, stepInformedTdee, updated, raw } = computeExpenditure(
    {
      trendWeight,
      calories: grid.map((d) => (hasValidCalories(d) ? d.calories : null)),
      steps: grid.map((d) => d.steps),
      weighIns: grid.map((d) => d.scaleWeight != null),
      initialTdee: data.initialTdee,
    },
    data.settings.algorithm,
  )
  return { grid, trendWeight, baseTdee, stepInformedTdee, updated, raw }
}

// ---------------------------------------------------------------- backup / sync payloads

/** Strips device-local settings (sync mode, server URL, token) before data leaves this device. */
export function toPortable(data: AppData): AppData {
  const settings = { ...data.settings }
  for (const k of DEVICE_LOCAL_SETTINGS) delete (settings as Partial<Settings>)[k]
  return { ...data, settings: settings as Settings }
}

/**
 * Accepts a backup/remote payload (already migrated to the current schema, see migrations.ts) while
 * keeping this device's sync configuration.
 */
export function fromPortable(local: AppData, incoming: AppData, now = Date.now()): AppData {
  if (!isAppData(incoming)) throw new Error('Not an openMacro state payload')
  const deviceSettings = Object.fromEntries(DEVICE_LOCAL_SETTINGS.map((k) => [k, local.settings[k]]))
  // Only known data keys: an unknown top-level key must never land in (or overwrite actions of) the store.
  const known = Object.fromEntries(DATA_KEYS.filter((k) => incoming[k] !== undefined).map((k) => [k, incoming[k]])) as Partial<AppData>
  return clampUpdatedAt(
    {
      ...createEmptyData(),
      ...known,
      ...(known.foodLogs ? { foodLogs: normalizeEntryTimes(known.foodLogs) } : {}),
      settings: { ...DEFAULT_SETTINGS, ...incoming.settings, ...deviceSettings },
    },
    now,
  )
}

/**
 * An entry time from outside (backup, sync, seed, import) as stored: 'HH:MM' (00:00–23:59) or null. An unambiguous
 * 'H:MM' gets its leading zero; anything else (empty, out of range, seconds, not a string) becomes null.
 */
export function normalizeEntryTime(time: unknown): string | null {
  const m = typeof time === 'string' ? /^(\d{1,2}):([0-5]\d)$/.exec(time) : null
  return m && Number(m[1]) < 24 ? `${m[1].padStart(2, '0')}:${m[2]}` : null
}

/** Entries with a time other than 'HH:MM' or null get a normalised copy; the rest (and the list) stay as they are. */
export function normalizeEntryTimes(logs: FoodLogEntry[]): FoodLogEntry[] {
  let changed = false
  const out = logs.map((l) => {
    const time = normalizeEntryTime(l.time)
    if (time === l.time) return l
    changed = true
    return { ...l, time }
  })
  return changed ? out : logs
}

/** Tolerance for an `updatedAt` from outside (backup, server) ahead of this clock (clock skew between devices). */
export const MAX_FUTURE_MS = 24 * 60 * 60 * 1000

/**
 * An `updatedAt` more than MAX_FUTURE_MS ahead (wrong clock, bad value) becomes `now`, so it cannot freeze
 * later pushes; the next local change is newer again. Values within the tolerance stay as they are.
 */
// Uses this device's clock: a device more than a day behind treats healthy server states as future ones.
export function clampUpdatedAt<T extends { updatedAt: number }>(data: T, now = Date.now()): T {
  return data.updatedAt > now + MAX_FUTURE_MS ? { ...data, updatedAt: now } : data
}

/** Every key of the persisted data (AppData), `deleted` before `updatedAt`. */
const DATA_KEYS: readonly (keyof AppData)[] = [
  ...(Object.keys(createEmptyData()) as (keyof AppData)[]).filter((k) => k !== 'updatedAt'),
  'deleted',
  'updatedAt',
]

/** The persisted data part of a state (drops everything else, e.g. store actions); `deleted` only when set. */
export function pickData(s: AppData): AppData {
  const out: Partial<Record<keyof AppData, unknown>> = {}
  for (const k of DATA_KEYS) if (k !== 'deleted' || s.deleted) out[k] = s[k]
  return out as AppData
}
const ARRAY_KEYS = ['foodLogs', 'foods', 'meals', 'goals', 'checkIns'] as const satisfies readonly (keyof AppData)[]
const NULLABLE_OBJECT_KEYS = ['profile', 'targets'] as const satisfies readonly (keyof AppData)[]

const isPlainObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/**
 * Structural check shared by every schema version (after migration): `updatedAt` finite, `days` a record of
 * objects, list keys (when present) arrays of objects, `settings` / `deleted` objects, `profile` / `targets`
 * an object or null. Field values inside the records are not checked.
 */
export function hasAppDataShape(x: unknown): boolean {
  if (!isPlainObject(x)) return false
  const o = x as Partial<Record<keyof AppData, unknown>>
  if (typeof o.updatedAt !== 'number' || !Number.isFinite(o.updatedAt)) return false
  if (!isPlainObject(o.days) || !Object.values(o.days).every(isPlainObject)) return false
  for (const k of ARRAY_KEYS) {
    const v = o[k]
    if (v !== undefined && !(Array.isArray(v) && v.every(isPlainObject))) return false
  }
  for (const k of NULLABLE_OBJECT_KEYS) if (o[k] !== undefined && o[k] !== null && !isPlainObject(o[k])) return false
  if (o.settings !== undefined && !isPlainObject(o.settings)) return false
  if (o.deleted !== undefined && !(isPlainObject(o.deleted) && Object.values(o.deleted).every(isPlainObject))) return false
  return true
}

/** Payload in the *current* schema version (use migrateAppData for older ones). */
export function isAppData(x: unknown): x is AppData {
  return hasAppDataShape(x) && (x as Partial<AppData>).schemaVersion === SCHEMA_VERSION
}
