import { hasAppDataShape, normalizeEntryTimes, SCHEMA_VERSION, type AppData } from './appState'
import type { FoodLogEntry } from './types'

/**
 * Data-model migrations. Every stored or transferred state (IndexedDB, JSON backups, sync payloads)
 * carries `schemaVersion`. When the model changes, bump SCHEMA_VERSION in appState.ts and add the step
 * `MIGRATIONS[old] = (o) => …` that turns a version-`old` payload into version `old + 1`.
 * Steps receive plain JSON objects and must be pure (no clock, no randomness), so they are easy to test.
 */
export type Migration = (state: Record<string, unknown>) => Record<string, unknown>

const DATA_SOURCES: readonly string[] = ['onboarding', 'file-import', 'dev-seed', 'backup', 'server']
const FOOD_SOURCES: readonly string[] = ['custom', 'recipe', 'openfoodfacts', 'imported']

/** `MIGRATIONS[n]` upgrades a payload from schema version n to n + 1. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  /** v2: saved meals. */
  1: (o) => ({ ...o, meals: Array.isArray(o.meals) ? o.meals : [] }),
  /** v3: check-in history. */
  2: (o) => ({ ...o, checkIns: Array.isArray(o.checkIns) ? o.checkIns : [] }),
  /** v4: neutral names for where data came from (unknown values become the generic import value). */
  3: (o) => ({
    ...o,
    source: typeof o.source === 'string' && DATA_SOURCES.includes(o.source) ? o.source : 'file-import',
    foods: Array.isArray(o.foods)
      ? o.foods.map((f) =>
          f && typeof f === 'object' && typeof (f as { source?: unknown }).source === 'string' && !FOOD_SOURCES.includes((f as { source: string }).source)
            ? { ...f, source: 'imported' }
            : f,
        )
      : o.foods,
  }),
}

export class SchemaError extends Error {
  constructor(
    message: string,
    readonly kind: 'invalid' | 'too-new' | 'missing-step',
  ) {
    super(message)
    this.name = 'SchemaError'
  }
}

/**
 * Brings any older openMacro payload up to the current schema. Throws a SchemaError for payloads that
 * are not openMacro data, that come from a newer app version (never downgrade them) or that have no
 * migration path.
 */
export function migrateAppData(
  raw: unknown,
  { migrations = MIGRATIONS, target = SCHEMA_VERSION }: { migrations?: Readonly<Record<number, Migration>>; target?: number } = {},
): AppData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new SchemaError('Not an openMacro data file', 'invalid')
  let state = raw as Record<string, unknown>
  const version = state.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new SchemaError('Not an openMacro data file', 'invalid')
  if (version > target) {
    throw new SchemaError(
      `This data comes from a newer version of openMacro (data version ${version}, this app supports ${target}). Please update the app.`,
      'too-new',
    )
  }
  for (let v = version; v < target; v++) {
    const step = migrations[v]
    if (!step) throw new SchemaError(`No migration from data version ${v} to ${v + 1}`, 'missing-step')
    state = { ...step(state), schemaVersion: v + 1 }
  }
  if (!hasAppDataShape(state)) throw new SchemaError('Not an openMacro data file', 'invalid')
  // Not a versioned step: every payload (also one already at the current version) stores entry times as 'HH:MM' or null.
  if (Array.isArray(state.foodLogs)) {
    const foodLogs = normalizeEntryTimes(state.foodLogs as FoodLogEntry[])
    if (foodLogs !== state.foodLogs) state = { ...state, foodLogs }
  }
  return state as unknown as AppData
}
