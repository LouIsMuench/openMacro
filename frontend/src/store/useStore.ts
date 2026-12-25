import { create } from 'zustand'
import { persist, type StorageValue } from 'zustand/middleware'
import {
  applySettings,
  createEmptyData,
  fromPortable,
  hasAppDataShape,
  initFromDataset,
  initFromOnboarding,
  normalizeEntryTimes,
  pickData,
  SCHEMA_VERSION,
  toPortable,
  upsertDay,
  type AppData,
  type DataSource,
  type OnboardingInput,
  type Settings,
} from '../lib/appState'
import { todayISO } from '../lib/dates'
import { declineCheckIn, editCurrentGoal, endDietBreak, performCheckIn, startDietBreakOn, startGoal } from '../lib/checkIn'
import { clearNutrition, setCompletion, setDayTotals, setWeighIn, type CompletionChoice } from '../lib/dataManager'
import { addLogs, copyLogs, copyLogsToDates, deleteLogs, fillMissingTotals, moveLogs, setEntryPortion, updateLog, removeFood, upsertFood } from '../lib/foodLog'
import { mergeFoods } from '../lib/foodEdits'
import { mergeHealthData, type HealthChanges, type HealthInput } from '../lib/healthImport'
import { mergeHealthWorkouts, type HealthWorkout, type WorkoutChanges } from '../lib/healthWorkouts'
import { mergeDataset } from '../lib/importMerge'
import type { OpenGymParsedData } from '../lib/opengym'
import { mergeOpenGymDataset } from '../lib/opengymMerge'
import { mergeStates, recordDeletions } from '../lib/syncMerge'
import { markMealLogged, relinkMeals, removeMeal, upsertMeal } from '../lib/meals'
import type { DayLog, FoodItem, FoodLogEntry, ImportedDataset, ISODate, Portion, SavedMeal } from '../lib/types'
import { migrateAppData } from '../lib/migrations'
import { batchedJSONStorage, idbStorage, type ListableStorage, pruneAsideCopies, saveFailed, STORAGE_KEY } from './storage'

export const DEV_SEED_URL = `${import.meta.env.BASE_URL}local_seed.json`

export const newId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export interface StoreActions {
  /** New user path 1: Mifflin-St Jeor onboarding. */
  completeOnboarding(input: OnboardingInput): void
  /** New user path 3: local development seed (only offered when /local_seed.json exists). */
  loadDevSeed(fetchImpl?: typeof fetch): Promise<ImportedDataset['meta']>
  importDataset(ds: ImportedDataset, source: DataSource): void
  /** New user path 2: reads the user's own export files (.xlsx/.csv) in the browser without applying them (then importDataset or mergeDataset). */
  parseTrackerFiles(files: Iterable<File>): Promise<ImportedDataset>
  /** Adds an import to the existing data instead of replacing it (lib/importMerge). */
  mergeDataset(ds: ImportedDataset): void
  logDay(date: ISODate, patch: Partial<Omit<DayLog, 'date'>>): void
  addFoodLogs(entries: FoodLogEntry[]): void
  /** Re-express an entry as `qty` × `portion` (unit change in the entry sheet). */
  setFoodLogPortion(id: string, qty: number, portion: Portion): void
  /** Replaces an entry's own calories and macros (quick entries and imports have no food to scale from). */
  setFoodLogValues(id: string, values: { name: string; calories: number; protein: number; carbs: number; fat: number }): void
  moveFoodLogs(ids: string[], date: ISODate, time?: string): void
  copyFoodLogs(ids: string[], date: ISODate, time?: string): void
  /** Copies entries onto several days; `move` takes the originals out afterwards. */
  copyFoodLogsToDates(ids: string[], dates: ISODate[], time?: string, move?: boolean): void
  deleteFoodLogs(ids: string[]): void
  /** Insert/replace a catalog item (custom food, recipe, cached Open Food Facts product). */
  saveFood(food: FoodItem, opts?: { refresh?: boolean }): void
  /** Remove a catalog item (logged entries keep their values). */
  deleteFood(id: string): void
  /** Merges a duplicate into another catalog item (entries, meals, recipes repointed). */
  mergeFoods(keepId: string, dropId: string): void
  /** Insert/replace a saved meal. */
  saveMeal(meal: SavedMeal): void
  deleteMeal(id: string): void
  /** Counts a use of a saved meal (sorting, suggestions). */
  markMealLogged(id: string, date: ISODate, hour?: number): void
  /**
   * Snapshot of the synced data (device-local settings excluded) for "Undo": calling the returned function
   * restores it. Meant for a few seconds after a destructive action, not as a history.
   */
  checkpoint(): () => void
  /** Data manager: set / clear (kg = null) a weigh-in. */
  setWeighIn(date: ISODate, kg: number | null, fatPercent?: number | null): void
  /** Data manager: user override whether a day's nutrition is complete. */
  setCompletion(date: ISODate, choice: CompletionChoice): void
  /** Data manager: edit totals of a day without food-log entries. */
  setDayTotals(date: ISODate, totals: { calories: number | null; protein: number | null; fat: number | null; carbs: number | null }): void
  /** Data manager: remove all nutrition (entries + totals) of a day. */
  clearNutrition(date: ISODate): void
  /** Weekly check-in: recompute daily targets from current expenditure & trend weight. */
  checkIn(today: ISODate): void
  declineCheckIn(today: ISODate): void
  /** New goal phase (Strategy → Goal): closes the current phase, sets the weekly rate. */
  startGoal(goal: { rate: number; goalWeight: number | null }, today: ISODate): void
  /** Edit the open goal phase (rate / goal weight) in place. */
  editGoal(patch: { rate?: number; goalWeight?: number | null }): void
  /** Diet break: maintenance for some weeks, then the previous rate (5.4). */
  startDietBreak(weeks: number, today: ISODate): void
  endDietBreak(): void
  updateSettings(patch: Partial<Settings>): void
  /** Backup JSON for download (device-local sync settings stripped). */
  exportBackup(): AppData
  restoreBackup(payload: unknown): void
  /** Adds OpenGym weigh-ins (never over your own) and workout summaries (lib/opengymMerge). */
  mergeOpenGym(data: OpenGymParsedData): void
  /** Adds health data (Health Connect or a CSV file; lib/healthImport). Writes nothing when nothing changed. */
  mergeHealth(input: HealthInput): HealthChanges
  /** Adds health-store workouts for the window (lib/healthWorkouts). Writes nothing when nothing changed. */
  mergeHealthWorkouts(workouts: HealthWorkout[], window: { from: ISODate; to: ISODate }): WorkoutChanges
  /** Adds a backup to the current data (keeps everything from both; same record → the newer state). */
  mergeBackup(payload: unknown): void
  /** Applies server state verbatim (keeps its `updatedAt`, so it is not echoed back). */
  applyRemote(payload: AppData): void
  reset(): void
}

/**
 * Why the stored state could not be loaded and is left untouched (nothing is written while set):
 * 'newer-version' = data from a newer app (after a downgrade), 'aside-failed' = a broken state could not be
 * kept aside first, 'read-failed' = the stored state could not be read at all. Not persisted. The UI should show this instead of the normal app.
 */
export type StorageBlocked = 'newer-version' | 'aside-failed' | 'read-failed'

export type StoreState = AppData & StoreActions & { storageBlocked?: StorageBlocked }

/** Extracts the persisted data part of the store (drops action functions). */
export const selectData: (s: StoreState) => AppData = pickData

export function createAppStore(storage: ListableStorage = idbStorage) {
  // Bursts of everyday changes are written in batches; whole-data replacements (onboarding, imports, restores)
  // are written at once so a closed tab right afterwards cannot lose them.
  const batched = batchedJSONStorage<AppData>(() => storage)
  // Nothing is written before the stored state has been read (and, if it cannot be loaded, kept aside), and
  // nothing at all while it is blocked. A write asked for before that is dropped, not delayed: it would carry the
  // state from before hydration (empty start plus the change) over the stored data, and hydration replaces it anyway.
  let blocked: StorageBlocked | undefined
  let loaded = false
  const whenWritable = <T>(write: () => Promise<T>): Promise<T | undefined> => (loaded && !blocked ? write() : Promise.resolve(undefined))
  const persistStorage: typeof batched = {
    ...batched,
    // The whole load happens here: the one step that runs for every stored version, sees the raw value and may wait.
    getItem: async (name) => {
      try {
        return await loadStored(storage, name, (b) => (blocked = b))
      } finally {
        loaded = true
      }
    },
    setItem: (name, value) => whenWritable(() => batched.setItem(name, value)),
    removeItem: (name) => whenWritable(() => batched.removeItem(name)),
    flush: () => whenWritable(() => batched.flush()),
  }
  /** The state the latest "Undo" goes back to (only one toast shows at a time). */
  let undoSnap: { data: AppData } | null = null
  const writeNow = () => void persistStorage.flush().catch(saveFailed)
  const store = create<StoreState>()(
    persist(
      (rawSet, get) => {
        // Every change records deleted entries, foods and meals (and clears the mark when one comes back),
        // so a deletion also holds when another device syncs for the first time (lib/syncMerge).
        const set = ((partial: Partial<StoreState> | ((s: StoreState) => Partial<StoreState>)) =>
          rawSet((s) => {
            const patch = typeof partial === 'function' ? partial(s) : partial
            if ('deleted' in patch) return patch // set on purpose (reset, a pulled server state)
            const next = recordDeletions(s, { ...selectData(s), ...patch } as AppData)
            return next.deleted === s.deleted ? patch : { ...patch, deleted: next.deleted }
          })) as typeof rawSet
        return {
          ...createEmptyData(),

          completeOnboarding: (input) => {
            set((s) => initFromOnboarding(selectData(s), input))
            writeNow()
          },

          loadDevSeed: async (fetchImpl = fetch) => {
            const res = await fetchImpl(DEV_SEED_URL)
            if (!res.ok) throw new Error(`Dev seed not available (${res.status})`)
            const ds = (await res.json()) as ImportedDataset
            get().importDataset(ds, 'dev-seed')
            return ds.meta
          },

          // A full replace (also the dev seed) is not a deletion: no marks, like reset / applyRemote, so a later sync
          // cannot delete the replaced records on other devices.
          importDataset: (ds, source) => {
            set((s) => ({ ...relinkMeals(fillMissingTotals(initFromDataset(selectData(s), ds, source))), deleted: undefined }))
            writeNow()
          },
          parseTrackerFiles: async (files) => {
            // Lazy: SheetJS is large and only needed for imports, not for everyday logging.
            const { importExportFiles } = await import('../lib/importer')
            return importExportFiles(files)
          },
          mergeDataset: (ds) => {
            set((s) => mergeDataset(selectData(s), ds))
            writeNow()
          },

          logDay: (date, patch) => set((s) => upsertDay(selectData(s), date, patch)),

          addFoodLogs: (entries) => set((s) => addLogs(selectData(s), entries)),
          setFoodLogPortion: (id, qty, portion) => set((s) => updateLog(selectData(s), id, (e) => setEntryPortion(e, qty, portion))),
          setFoodLogValues: (id, v) =>
            set((s) =>
              updateLog(selectData(s), id, (e) => ({
                ...e,
                foodName: v.name.trim() || e.foodName,
                calories: v.calories,
                protein: v.protein,
                carbs: v.carbs,
                fat: v.fat,
              })),
            ),
          moveFoodLogs: (ids, date, time) => set((s) => moveLogs(selectData(s), ids, date, time)),
          copyFoodLogs: (ids, date, time) => set((s) => copyLogs(selectData(s), ids, date, time, newId)),
          copyFoodLogsToDates: (ids, dates, time, move) => set((s) => copyLogsToDates(selectData(s), ids, dates, time, newId, { removeSource: !!move })),
          deleteFoodLogs: (ids) => set((s) => deleteLogs(selectData(s), ids)),
          saveFood: (food, opts) => set((s) => upsertFood(selectData(s), food, Date.now(), opts)),
          deleteFood: (id) => set((s) => removeFood(selectData(s), id)),
          mergeFoods: (keepId, dropId) => set((s) => mergeFoods(selectData(s), keepId, dropId)),
          saveMeal: (meal) => set((s) => upsertMeal(selectData(s), meal)),
          deleteMeal: (id) => set((s) => removeMeal(selectData(s), id)),
          markMealLogged: (id, date, hour) => set((s) => markMealLogged(selectData(s), id, date, Date.now(), hour)),
          // Full snapshot of the synced data (imports and restores also change start date, profile …);
          // device-local settings are kept as they are now.
          checkpoint: () => {
            const snap = { data: selectData(get()) }
            undoSnap = snap
            return () => set((s) => ({ ...fromPortable(selectData(s), snap.data), updatedAt: Date.now() }))
          },
          setWeighIn: (date, kg, fatPercent = null) => set((s) => setWeighIn(selectData(s), date, kg, fatPercent)),
          setCompletion: (date, choice) => set((s) => setCompletion(selectData(s), date, choice)),
          setDayTotals: (date, totals) => set((s) => setDayTotals(selectData(s), date, totals)),
          clearNutrition: (date) => set((s) => clearNutrition(selectData(s), date)),
          checkIn: (today) => set((s) => performCheckIn(selectData(s), today)),
          declineCheckIn: (today) => set((s) => declineCheckIn(selectData(s), today)),
          startGoal: (goal, today) => set((s) => startGoal(selectData(s), goal, today)),
          editGoal: (patch) => set((s) => editCurrentGoal(selectData(s), patch, todayISO())),
          startDietBreak: (weeks, today) => set((s) => startDietBreakOn(selectData(s), weeks, today)),
          endDietBreak: () => set((s) => endDietBreak(selectData(s))),

          updateSettings: (patch) => set((s) => applySettings(selectData(s), patch)),

          exportBackup: () => toPortable(selectData(get())),

          mergeOpenGym: (og) => {
            set((s) => mergeOpenGymDataset(selectData(s), og).data)
            writeNow()
          },

          mergeHealth: (input) => {
            const data = selectData(get())
            const r = mergeHealthData(data, input)
            if (r.data !== data) set(r.data)
            return r.changes
          },
          mergeHealthWorkouts: (workouts, window) => {
            const data = selectData(get())
            const r = mergeHealthWorkouts(data, workouts, window)
            if (r.data !== data) set(r.data)
            return r.changes
          },

          // A restore replaces the data: deletion marks come from the backup too (none when it has none, like
          // reset / applyRemote), so the device's old marks cannot make a later sync drop restored records.
          restoreBackup: (payload) => {
            set((s) => {
              const incoming = fromPortable(selectData(s), migrateAppData(payload))
              return { ...incoming, deleted: incoming.deleted, source: 'backup', updatedAt: Date.now() }
            })
            writeNow()
          },
          mergeBackup: (payload) => {
            set((s) => {
              const incoming = fromPortable(selectData(s), migrateAppData(payload))
              return mergeStates(null, selectData(s), incoming).data
            })
            writeNow()
          },

          // `updatedAt` as the syncer decided (already clamped in lib/api parseRemote; a merge result is clamped + 1).
          applyRemote: (payload) =>
            set((s) => {
              const now = selectData(s)
              const next = { ...fromPortable(now, payload), updatedAt: payload.updatedAt, deleted: payload.deleted }
              // What the other device changed also belongs into the state "Undo" goes back to, or undo would delete it there.
              if (undoSnap) undoSnap.data = mergeStates(now, undoSnap.data, next).data
              return next
            }),

          reset: () => {
            set((s) => ({ ...createEmptyData(), deleted: undefined, settings: { ...createEmptyData().settings, ...pickSync(s.settings) } }))
            writeNow()
          },
        }
      },
      {
        name: STORAGE_KEY,
        // The persist envelope version follows the data schema. The stored state is already loaded (migrated,
        // checked, repaired) in getItem (loadStored); an older envelope only makes zustand write the result back.
        version: SCHEMA_VERSION,
        migrate: (loadedState) => loadedState as AppData,
        merge: (persisted, current) => {
          if (blocked) return { ...current, storageBlocked: blocked }
          if (!persisted || persisted === UNLOADABLE) return current
          return { ...current, ...(persisted as AppData) }
        },
        storage: persistStorage,
        partialize: selectData,
      },
    ),
  )
  /** Writes pending changes to IndexedDB now (normally batched, see batchedJSONStorage). */
  return Object.assign(store, { flushPersist: persistStorage.flush })
}

/** What loadStored hands on for a state that could not be loaded and is kept aside: merge starts empty. */
const UNLOADABLE = Object.freeze({}) as AppData

/**
 * Reads and loads the stored state (persist getItem). Never throws, so hydration always finishes (a throw used to
 * leave the app on "Loading" forever):
 * - a failed read (storage unavailable) blocks: the unread data is never replaced;
 * - data from a newer app (after a downgrade) is never loaded and never overwritten (blocked);
 * - a state that cannot be loaded (not JSON, bad shape, failed migration or repair) is first copied aside as it is
 *   stored (envelope included) under its own key; only once that write succeeded may the empty start replace it.
 *   If keeping it aside fails, the stored state stays untouched (blocked).
 */
async function loadStored(storage: ListableStorage, name: string, block: (b: StorageBlocked) => void): Promise<StorageValue<AppData> | null> {
  let raw: string | null
  try {
    raw = await storage.getItem(name)
  } catch (error) {
    // Unread data must not be replaced by the empty start: block until a later start can read it.
    console.error('Reading the stored state failed', error)
    block('read-failed')
    return null
  }
  if (raw == null) return null
  try {
    const { state, version } = JSON.parse(raw) as StorageValue<unknown>
    if ((typeof version === 'number' && version > SCHEMA_VERSION) || isNewerState(state)) {
      block('newer-version')
      return null
    }
    const data = { ...createEmptyData(), ...((version === SCHEMA_VERSION ? state : migrateAppData(state)) as object) } as AppData
    if (!hasAppDataShape(data)) throw new Error('Stored state has an invalid shape')
    // Repairs data imported before day totals were filled from food entries; entry times as 'HH:MM' or null, also
    // for a state already at the current version (which skips the migration).
    return { state: fillMissingTotals({ ...data, foodLogs: normalizeEntryTimes(data.foodLogs) }), version }
  } catch (error) {
    console.error('Stored state could not be loaded', error)
    try {
      await storage.setItem(`${name}.corrupt.${Date.now()}`, raw)
      await pruneAsideCopies(storage, name)
    } catch (e) {
      console.error('Keeping the stored state aside failed', e)
      block('aside-failed')
      return null
    }
    // Any version but the current one: zustand then writes the empty start over the original (kept aside now).
    return { state: UNLOADABLE, version: -1 }
  }
}

/** A stored state written by a newer app (schema version above this app's). */
const isNewerState = (x: unknown) => {
  const v = (x as { schemaVersion?: unknown } | null)?.schemaVersion
  return typeof v === 'number' && v > SCHEMA_VERSION
}

const pickSync = ({ syncMode, serverUrl, syncToken }: Settings) => ({ syncMode, serverUrl, syncToken })

export type AppStore = ReturnType<typeof createAppStore>

export const useStore = createAppStore()

/** Resolves once the persisted state has been read from IndexedDB. */
export function whenHydrated(store: AppStore = useStore): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve()
  return new Promise((resolve) => {
    const unsub = store.persist.onFinishHydration(() => {
      unsub()
      resolve()
    })
  })
}
