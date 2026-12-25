import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { clear, get, keys, set } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyData, pickData, SCHEMA_VERSION, upsertDay } from '../lib/appState'
import { addLogs, entryFromFood, quickAddEntry } from '../lib/foodLog'
import { SchemaError } from '../lib/migrations'
import type { ImportedDataset } from '../lib/types'
import { hasSeed, loadSeed, SEED_PATH } from '../lib/testing/seed'
import { idbStorage, requestPersistentStorage, STORAGE_KEY } from './storage'
import { createAppStore, selectData, whenHydrated, type StoreState } from './useStore'

/** Switch for a load step that throws after a successful migration (no real input reaches that path). */
const throwInFillTotals = vi.hoisted(() => ({ on: false }))
vi.mock('../lib/foodLog', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../lib/foodLog')>()
  return {
    ...orig,
    fillMissingTotals: (d: Parameters<typeof orig.fillMissingTotals>[0]) => {
      if (throwInFillTotals.on) throw new Error('fillMissingTotals failed')
      return orig.fillMissingTotals(d)
    },
  }
})

const onboarding = {
  sex: 'male' as const,
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activity: 'moderate' as const,
  goalRatePctPerWeek: -0.5,
  date: '2026-11-04',
}

/** Stores of the running test; their batched writes are flushed before the next test clears IndexedDB. */
const stores: ReturnType<typeof createAppStore>[] = []

async function freshStore() {
  const store = createAppStore()
  stores.push(store)
  await whenHydrated(store)
  return store
}

/** Zustand persist writes asynchronously; wait until IndexedDB reflects the predicate. */
async function persisted(pred: (s: { state: Record<string, unknown> }) => boolean) {
  await vi.waitFor(
    async () => {
      const raw = await get<string>(STORAGE_KEY)
      expect(raw && pred(JSON.parse(raw))).toBeTruthy()
    },
    { timeout: 5000 },
  )
}

beforeEach(() => clear())
afterEach(async () => {
  for (const s of stores.splice(0)) await s.flushPersist().catch(() => {})
})

describe('useStore persistence (IndexedDB via idb-keyval)', () => {
  it('starts uninitialized in local mode on an empty IndexedDB', async () => {
    const s = (await freshStore()).getState()
    expect(s.initialized).toBe(false)
    expect(s.settings.syncMode).toBe('local')
  })

  it(`persists under "${STORAGE_KEY}" and rehydrates into a new store instance`, async () => {
    const a = await freshStore()
    a.getState().completeOnboarding(onboarding)
    a.getState().logDay('2026-11-05', { scaleWeight: 79.8, steps: 9500 })
    await persisted((p) => !!(p.state.days as Record<string, unknown>)['2026-11-05'])

    const raw = JSON.parse((await get<string>(STORAGE_KEY))!)
    expect(raw.version).toBe(SCHEMA_VERSION)
    expect(Object.values(raw.state).some((v) => typeof v === 'function')).toBe(false)

    const b = await freshStore()
    expect(b.getState()).toMatchObject({ initialized: true, source: 'onboarding', initialTdee: 2759 })
    expect(b.getState().days['2026-11-05']).toMatchObject({ scaleWeight: 79.8, steps: 9500 })
  })

  it('device-local sync settings do not bump updatedAt; synced settings do', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const before = s.getState().updatedAt
    await new Promise((r) => setTimeout(r, 2))
    s.getState().updateSettings({ syncMode: 'server', serverUrl: 'http://pi/api', syncToken: 't' })
    expect(s.getState().updatedAt).toBe(before)
    s.getState().updateSettings({ proteinGPerKg: 2 })
    expect(s.getState().updatedAt).toBeGreaterThan(before)
  })

  it('reset wipes data but keeps the device sync configuration', async () => {
    const s = await freshStore()
    s.getState().updateSettings({ syncMode: 'server', serverUrl: 'http://pi:8787/api', syncToken: 'x' })
    s.getState().completeOnboarding(onboarding)
    s.getState().reset()
    expect(s.getState()).toMatchObject({ initialized: false, days: {} })
    expect(s.getState().settings).toMatchObject({ syncMode: 'server', serverUrl: 'http://pi:8787/api', syncToken: 'x' })
  })

  it('backup export strips the sync token; restore round-trips the data', async () => {
    const s = await freshStore()
    s.getState().updateSettings({ syncToken: 'secret' })
    s.getState().completeOnboarding(onboarding)
    const backup = JSON.parse(JSON.stringify(s.getState().exportBackup()))
    expect(JSON.stringify(backup)).not.toContain('secret')

    const t = await freshStore()
    t.getState().reset()
    t.getState().restoreBackup(backup)
    expect(t.getState()).toMatchObject({ initialized: true, source: 'backup', initialTdee: 2759 })
    expect(() => t.getState().restoreBackup({ hello: 'world' })).toThrow()
  })
})

describe('new-user initialization paths', () => {
  it('loadDevSeed imports /local_seed.json', async () => {
    const ds = {
      version: 1,
      meta: { sources: [], cutoffDate: null, startDate: '2024-04-10', endDate: '2024-04-10', dayCount: 1, foodLogCount: 0, foodCount: 0 },
      days: [
        {
          date: '2024-04-10',
          scaleWeight: 82.73,
          steps: null,
          calories: null,
          protein: null,
          carbs: null,
          fat: null,
          isPartial: false,
          mfTrendWeight: 82.89,
          mfExpenditure: 3120,
        },
      ],
      foodLogs: [],
      foods: [],
    }
    const f = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(ds)))
    const s = await freshStore()
    const meta = await s.getState().loadDevSeed(f)
    expect(f).toHaveBeenCalledWith('/local_seed.json')
    expect(meta.dayCount).toBe(1)
    expect(s.getState()).toMatchObject({ initialized: true, source: 'dev-seed', initialTdee: 3120, initialTrendWeight: 82.89 })
  })

  it('loadDevSeed fails cleanly when the seed is missing', async () => {
    const s = await freshStore()
    await expect(s.getState().loadDevSeed(vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 404 })))).rejects.toThrow(/404/)
    expect(s.getState().initialized).toBe(false)
  })

  it.skipIf(!hasSeed)('loads the real local_seed.json (924 days, 4010 logs, 258 foods) and persists it', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(new Response(readFileSync(SEED_PATH)))
    const s = await freshStore()
    await s.getState().loadDevSeed(f)
    const seed = loadSeed()
    expect(Object.keys(s.getState().days)).toHaveLength(seed.days.length)
    expect(s.getState().foodLogs).toHaveLength(4010)
    expect(s.getState().foods).toHaveLength(258)
    await persisted((p) => (p.state.foodLogs as unknown[]).length === 4010)
  })
})

describe('food logging actions', () => {
  it('add / re-weigh / copy / move / delete keep day totals in sync and persist', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().saveFood({ id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } })
    const food = s.getState().foods[0]
    s.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-04', '08:00', 'l1')])
    expect(s.getState().days['2026-11-04']).toMatchObject({ calories: 380, scaleWeight: 80 })
    expect(s.getState().foods[0].logCount).toBe(1)

    s.getState().setFoodLogPortion('l1', 50, { label: 'g', grams: 1 })
    s.getState().copyFoodLogs(['l1'], '2026-11-05', '09:00')
    expect(s.getState().days['2026-11-05'].calories).toBe(190)
    s.getState().moveFoodLogs(['l1'], '2026-11-05')
    expect(s.getState().days['2026-11-04'].calories).toBeNull()
    expect(s.getState().days['2026-11-05'].calories).toBe(380)
    const ids = s.getState().foodLogs.map((l) => l.id)
    expect(new Set(ids).size).toBe(2)

    await persisted((p) => (p.state.foodLogs as unknown[]).length === 2)
    s.getState().deleteFoodLogs(ids)
    expect(s.getState().foodLogs).toEqual([])
  })

  it('checkpoint restores entries, day totals and catalog (undo)', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().saveFood({ id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } })
    s.getState().addFoodLogs([entryFromFood(s.getState().foods[0], 100, '2026-11-04', '08:00', 'l1')])
    const before = s.getState()

    const undo = s.getState().checkpoint()
    s.getState().deleteFoodLogs(['l1'])
    s.getState().deleteFood('oats')
    expect(s.getState().days['2026-11-04'].calories).toBeNull()
    expect(s.getState().foods).toEqual([])

    await new Promise((r) => setTimeout(r, 2))
    undo()
    expect(s.getState().foodLogs).toEqual(before.foodLogs)
    expect(s.getState().days['2026-11-04'].calories).toBe(380)
    expect(s.getState().foods).toEqual(before.foods)
    expect(s.getState().updatedAt).toBeGreaterThan(before.updatedAt) // so sync pushes the restored state
  })

  it('undo after a sync takes back only the own change, not what came from the other device', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const day = '2026-11-04'
    const entry = (id: string, calories: number) => quickAddEntry({ calories }, day, '08:00', id)
    s.getState().addFoodLogs([entry('old', 100)])
    const undo = s.getState().checkpoint()
    s.getState().deleteFoodLogs(['old'])
    s.getState().addFoodLogs([entry('mine', 200)])
    // The sync brings an entry of the same day and a weigh-in of another one.
    const merged = upsertDay(addLogs(selectData(s.getState()), [entry('theirs', 300)]), '2026-11-05', { scaleWeight: 79 })
    s.getState().applyRemote(merged)
    undo()
    expect(
      s
        .getState()
        .foodLogs.map((l) => l.id)
        .sort(),
    ).toEqual(['old', 'theirs'])
    expect(s.getState().days[day].calories).toBe(400)
    expect(s.getState().days['2026-11-05'].scaleWeight).toBe(79)
    expect(Object.keys(s.getState().deleted?.foodLogs ?? {})).toEqual(['mine'])
  })
})

describe('the day note', () => {
  it('survives a weigh-in, clearing the nutrition and a backup round trip', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().logDay('2026-11-04', { note: 'Travelling' })
    // Another value of the same day must not take it with it.
    s.getState().setWeighIn('2026-11-04', 79.4)
    s.getState().logDay('2026-11-04', { steps: 9000 })
    expect(s.getState().days['2026-11-04']).toMatchObject({ note: 'Travelling', steps: 9000, scaleWeight: 79.4 })
    s.getState().clearNutrition('2026-11-04')
    expect(s.getState().days['2026-11-04'].note).toBe('Travelling')

    const backup = JSON.parse(JSON.stringify(s.getState().exportBackup()))
    const t = await freshStore()
    t.getState().restoreBackup(backup)
    expect(t.getState().days['2026-11-04'].note).toBe('Travelling')

    // Emptying it takes it out again.
    s.getState().logDay('2026-11-04', { note: undefined })
    expect(s.getState().days['2026-11-04'].note).toBeUndefined()
  })
})

describe('selectData (the persisted data part of the store)', () => {
  // Written out on purpose: deriving the list from createEmptyData() would only test the code against itself.
  const KEYS = [
    'schemaVersion',
    'initialized',
    'source',
    'profile',
    'startDate',
    'initialTdee',
    'initialTrendWeight',
    'days',
    'foodLogs',
    'foods',
    'meals',
    'targets',
    'goals',
    'checkIns',
    'settings',
    'deleted',
    'updatedAt',
  ]

  it('keeps every data key in order (same values), drops the actions, and `deleted` only when set', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().saveFood({ id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } })
    s.getState().addFoodLogs([entryFromFood(s.getState().foods[0], 100, '2026-11-04', '08:00', 'l1')])
    s.getState().saveMeal({ id: 'm1', name: 'Breakfast', items: [], logCount: 0, lastLogged: null })
    s.getState().deleteFoodLogs(['l1'])
    const full = s.getState()
    expect(full.deleted?.foodLogs).toHaveProperty('l1')
    const picked = selectData(full) as unknown as Record<string, unknown>
    expect(Object.keys(picked)).toEqual(KEYS)
    for (const k of KEYS) expect(picked[k], k).toBe((full as unknown as Record<string, unknown>)[k])
    expect(Object.keys(pickData(full))).toEqual(KEYS)
    expect(pickData(full)).toEqual(picked)

    for (const deleted of [undefined, null, 0]) {
      const state = { ...full, deleted } as unknown as StoreState
      expect(Object.keys(selectData(state))).toEqual(KEYS.filter((k) => k !== 'deleted'))
      expect(pickData(state)).toEqual(selectData(state))
      expect(Object.keys(pickData(state))).toEqual(KEYS.filter((k) => k !== 'deleted'))
    }
    // Wait for this test's own write, so it cannot land after the next test's clear().
    await persisted((p) => !!(p.state.deleted as { foodLogs?: Record<string, number> } | undefined)?.foodLogs?.l1)
  })
})

describe('health merges (mergeHealth, mergeHealthWorkouts)', () => {
  const NOW = new Date('2026-11-06T12:00:00').getTime()
  const workouts = [{ start: '2026-11-03T07:00:00', end: '2026-11-03T08:00:00', durationSeconds: 3600, kind: 'running', energyKcal: 500, id: 'w1' }]
  const window = { from: '2026-11-01', to: '2026-11-06' }

  it('write through the store; an unchanged merge leaves state, updatedAt and subscribers untouched', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    try {
      const s = await freshStore()
      s.getState().completeOnboarding(onboarding)
      const input = { steps: [{ date: '2026-11-03', count: 9000 }] }

      vi.setSystemTime(NOW + 1000)
      expect(s.getState().mergeHealth(input)).toMatchObject({ steps: 1 })
      expect(s.getState().days['2026-11-03']).toMatchObject({ steps: 9000, sources: { steps: 'health' } })
      expect(s.getState().mergeHealthWorkouts(workouts, window)).toMatchObject({ days: 1 })
      expect(s.getState().days['2026-11-03'].workoutSummary).toBeDefined()
      expect(s.getState().updatedAt).toBe(NOW + 1000)

      const state = s.getState()
      const listener = vi.fn()
      const unsubscribe = s.subscribe(listener)
      vi.setSystemTime(NOW + 2000)
      expect(s.getState().mergeHealth(input)).toMatchObject({ steps: 0 })
      expect(s.getState().mergeHealthWorkouts(workouts, window)).toMatchObject({ days: 0, removed: 0 })
      unsubscribe()
      expect(s.getState()).toBe(state)
      expect(s.getState().updatedAt).toBe(NOW + 1000)
      expect(listener).not.toHaveBeenCalled()
      // Wait for this test's own write, so it cannot land after the next test's clear().
      await persisted((p) => {
        const day = (p.state.days as Record<string, { steps?: number; workoutSummary?: unknown }>)['2026-11-03']
        return day?.steps === 9000 && !!day.workoutSummary
      })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('requestPersistentStorage', () => {
  it('calls navigator.storage.persist() and never throws', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    expect(await requestPersistentStorage({ storage: { persist, persisted: async () => false } } as never)).toBe(true)
    expect(persist).toHaveBeenCalledOnce()
    expect(await requestPersistentStorage({ storage: { persisted: async () => true, persist } } as never)).toBe(true)
    expect(persist).toHaveBeenCalledOnce() // already persisted → no second prompt
    expect(await requestPersistentStorage({ storage: { persist: () => Promise.reject(new Error('x')) } } as never)).toBe(false)
    expect(await requestPersistentStorage(undefined)).toBe(false)
  })
})

describe('full replace and backup merge', () => {
  it('undo also reverts a full replace (start date, profile, settings stay consistent)', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().updateSettings({ syncToken: 'device-secret' })
    const before = { startDate: s.getState().startDate, profile: s.getState().profile, initialTdee: s.getState().initialTdee }
    const undo = s.getState().checkpoint()
    s.getState().restoreBackup({ ...s.getState().exportBackup(), startDate: '2020-01-01', profile: null, initialTdee: 1500, updatedAt: 5 })
    expect(s.getState().startDate).toBe('2020-01-01')
    undo()
    expect(s.getState()).toMatchObject(before)
    expect(s.getState().settings.syncToken).toBe('device-secret')
  })

  it('merging a backup keeps entries from both sides', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().saveFood({ id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } })
    const food = s.getState().foods[0]
    const backup = { ...s.getState().exportBackup() }
    backup.foodLogs = [entryFromFood(food, 50, '2026-11-03', '08:00', 'from-backup')]
    s.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-04', '08:00', 'here')])
    s.getState().mergeBackup(backup)
    expect(
      s
        .getState()
        .foodLogs.map((l) => l.id)
        .sort(),
    ).toEqual(['from-backup', 'here'])
    expect(s.getState().days['2026-11-03'].calories).toBe(190)
  })
})

describe('store actions: import, portions, meals, goal', () => {
  const oats = { id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
  const day = (date: string, calories: number | null) => ({
    date,
    scaleWeight: 80,
    steps: null,
    calories,
    protein: null,
    carbs: null,
    fat: null,
    isPartial: false,
  })

  it('importDataset replaces the data and fills missing day totals from the entries', async () => {
    const ds: ImportedDataset = {
      version: 1,
      meta: { sources: ['x.csv'], cutoffDate: null, startDate: '2025-01-01', endDate: '2025-01-02', dayCount: 2, foodLogCount: 2, foodCount: 1 },
      days: [{ ...day('2025-01-01', null), mfExpenditure: 2600, mfTrendWeight: 80.5 }, day('2025-01-02', 2000)],
      foodLogs: [entryFromFood(oats, 100, '2025-01-01', '08:00', 'a'), entryFromFood(oats, 50, '2025-01-02', '08:00', 'b')],
      foods: [oats],
    }
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const { profile, settings, goals } = s.getState()
    s.getState().importDataset(ds, 'file-import')
    expect(s.getState()).toMatchObject({ initialized: true, source: 'file-import', startDate: '2025-01-01', initialTdee: 2600, initialTrendWeight: 80.5 })
    expect(s.getState()).toMatchObject({ profile, settings, goals }) // onboarding profile, settings and goal survive
    expect(Object.keys(s.getState().days).sort()).toEqual(['2025-01-01', '2025-01-02']) // onboarding day is gone
    expect(s.getState().days['2025-01-01'].calories).toBe(380) // missing total computed from the entry
    expect(s.getState().days['2025-01-02'].calories).toBe(2000) // an imported total stays
    await persisted((p) => (p.state.foodLogs as unknown[]).length === 2)
  })

  it('setFoodLogPortion rescales the entry and the day totals follow', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().addFoodLogs([entryFromFood(oats, 100, '2026-11-04', '08:00', 'l1')])
    s.getState().setFoodLogPortion('l1', 2, { label: 'Scoop', grams: 40 })
    expect(s.getState().foodLogs[0]).toMatchObject({ servingSize: 'Scoop', servingQty: 2, servingWeightG: 40, calories: 304 })
    expect(s.getState().days['2026-11-04'].calories).toBe(304)

    s.getState().setFoodLogPortion('l1', 0, { label: 'Scoop', grams: 40 }) // zero grams: entry stays as it is
    expect(s.getState().foodLogs[0].calories).toBe(304)
    await persisted((p) => (p.state.foodLogs as { calories: number }[])[0]?.calories === 304)
  })

  it('saveMeal adds or replaces by id; deleteMeal records the deletion mark', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const meal = { id: 'm1', name: 'Breakfast', items: [{ foodId: 'oats', name: 'Oats', qty: 80, unit: 'g', unitGrams: 1 }], logCount: 0, lastLogged: null }
    s.getState().saveMeal(meal)
    s.getState().saveMeal({ ...meal, name: 'Porridge' })
    expect(s.getState().meals).toEqual([{ ...meal, name: 'Porridge' }])
    expect(s.getState().deleted).toBeUndefined()

    const before = s.getState().updatedAt
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(before + 1000)
      s.getState().deleteMeal('m1')
    } finally {
      vi.useRealTimers()
    }
    expect(s.getState().meals).toEqual([])
    expect(s.getState().deleted?.meals).toEqual({ m1: before + 1000 })
    expect(s.getState().updatedAt).toBe(before + 1000)
    await persisted((p) => !!(p.state.deleted as { meals?: object } | undefined)?.meals)
  })

  it('editGoal edits the open goal in place and keeps the rate setting in step', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    s.getState().editGoal({ rate: -0.25, goalWeight: 75 })
    expect(s.getState().goals).toEqual([{ start: '2026-11-04', end: null, startWeight: 80, rate: -0.25, goalWeight: 75 }])
    expect(s.getState().settings.goalRatePctPerWeek).toBe(-0.25)

    s.getState().editGoal({ goalWeight: null }) // without a rate the setting stays
    expect(s.getState().goals[0]).toMatchObject({ rate: -0.25, goalWeight: null })
    expect(s.getState().settings.goalRatePctPerWeek).toBe(-0.25)
    await persisted((p) => {
      const g = (p.state.goals as { rate: number; goalWeight: unknown }[])[0]
      return g?.rate === -0.25 && g.goalWeight === null
    })
  })

  it('editGoal without an open goal changes nothing: no rate without a goal behind it', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    // Every phase ended – an import, a sync or a hand-edited backup can leave this behind.
    s.setState({ goals: s.getState().goals.map((g) => ({ ...g, end: '2026-11-20' })) })
    const goals = JSON.parse(JSON.stringify(s.getState().goals))
    const rate = s.getState().settings.goalRatePctPerWeek

    s.getState().editGoal({ rate: rate + 0.25, goalWeight: 90 })
    expect(s.getState().goals).toEqual(goals)
    expect(s.getState().settings.goalRatePctPerWeek).toBe(rate)
  })
})

describe('deletion marks in the store', () => {
  it('deleting an entry records it; undo takes the mark away again', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const food = { id: 'f1', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
    s.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-04', '08:00', 'x1')])
    expect(s.getState().deleted).toBeUndefined()
    const undo = s.getState().checkpoint()
    s.getState().deleteFoodLogs(['x1'])
    expect(Object.keys(s.getState().deleted?.foodLogs ?? {})).toEqual(['x1'])
    undo()
    expect(s.getState().foodLogs.map((l) => l.id)).toEqual(['x1'])
    expect(s.getState().deleted).toBeUndefined()
    s.getState().deleteFoodLogs(['x1'])
    s.getState().reset()
    expect(s.getState().deleted).toBeUndefined() // a reset is not a deletion to sync
  })

  it("restoreBackup takes the marks from the backup; the device's old marks do not survive", async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const food = { id: 'f1', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
    s.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-04', '08:00', 'x1')])
    const backup = JSON.parse(JSON.stringify(s.getState().exportBackup())) // no marks yet
    // After the backup: one entry deleted on this device, one added that the backup does not have.
    s.getState().addFoodLogs([entryFromFood(food, 50, '2026-11-04', '09:00', 'y1'), entryFromFood(food, 20, '2026-11-04', '10:00', 'z1')])
    s.getState().deleteFoodLogs(['y1'])
    expect(Object.keys(s.getState().deleted?.foodLogs ?? {})).toEqual(['y1'])

    s.getState().restoreBackup(backup)
    expect(s.getState().foodLogs.map((l) => l.id)).toEqual(['x1'])
    // Neither the old mark (y1) nor a mark for the replaced z1: the backup has none, so the state has none.
    expect(s.getState().deleted).toBeUndefined()

    s.getState().deleteFoodLogs(['x1'])
    const withMarks = JSON.parse(JSON.stringify(s.getState().exportBackup()))
    s.getState().restoreBackup(backup)
    s.getState().restoreBackup(withMarks)
    expect(Object.keys(s.getState().deleted?.foodLogs ?? {})).toEqual(['x1']) // marks in the backup are kept
    await persisted((p) => !!(p.state.deleted as { foodLogs?: object } | undefined)?.foodLogs)
  })

  it("mergeBackup keeps the device's marks (merge, not replace)", async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const food = { id: 'f1', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
    s.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-04', '08:00', 'x1')])
    const backup = JSON.parse(JSON.stringify(s.getState().exportBackup()))
    s.getState().deleteFoodLogs(['x1'])
    s.getState().mergeBackup(backup)
    expect(s.getState().deleted?.foodLogs).toHaveProperty('x1')
    expect(s.getState().foodLogs).toEqual([])
    await persisted((p) => !!(p.state.deleted as { foodLogs?: object } | undefined)?.foodLogs)
  })

  // A full replace is not a deletion: marks for the replaced records would make a later sync delete them elsewhere.
  it.each(['importDataset', 'loadDevSeed'] as const)('%s replaces the data without deletion marks (none before, none after)', async (action) => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    const food = { id: 'f1', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
    s.getState().saveFood(food)
    s.getState().saveMeal({ id: 'm1', name: 'Breakfast', items: [] } as unknown as Parameters<StoreState['saveMeal']>[0])
    s.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-04', '08:00', 'x1'), entryFromFood(food, 50, '2026-11-04', '09:00', 'y1')])
    s.getState().deleteFoodLogs(['y1']) // an old mark of this device
    const ds: ImportedDataset = {
      version: 1,
      meta: { sources: [], cutoffDate: null, startDate: '2025-01-01', endDate: '2025-01-01', dayCount: 0, foodLogCount: 0, foodCount: 0 },
      days: [],
      foodLogs: [],
      foods: [],
    }
    if (action === 'importDataset') s.getState().importDataset(ds, 'file-import')
    else await s.getState().loadDevSeed(vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(ds))))
    expect(s.getState().foodLogs).toEqual([])
    expect(s.getState().deleted).toBeUndefined()
  })
})

describe('malformed backups and stored states', () => {
  const payload = (extra: Record<string, unknown>) => ({ schemaVersion: SCHEMA_VERSION, updatedAt: 1, days: {}, deleted: {}, initialized: true, ...extra })

  it('restoreBackup rejects a malformed shape and keeps the current data', async () => {
    const s = await freshStore()
    s.getState().completeOnboarding(onboarding)
    expect(() => s.getState().restoreBackup(payload({ foodLogs: {} }))).toThrow(SchemaError)
    expect(() => s.getState().mergeBackup(payload({ foods: null }))).toThrow(SchemaError)
    expect(s.getState()).toMatchObject({ initialized: true, source: 'onboarding' })
  })

  it('an unknown key in a backup cannot overwrite a store action', async () => {
    const s = await freshStore()
    s.getState().restoreBackup(payload({ restoreBackup: 1, checkIn: 'x' }))
    expect(typeof s.getState().restoreBackup).toBe('function')
    expect(typeof s.getState().checkIn).toBe('function')
  })

  // F1: a throwing persist `migrate` used to leave hasHydrated false, so the app stayed on "Loading" forever.
  // A stored state that cannot be loaded is copied aside (raw, under its own key) before anything overwrites it.
  describe('a stored state that cannot be loaded or comes from a newer app', () => {
    const oldBroken = { ...payload({ foodLogs: {} }), schemaVersion: 3 }
    const envelope = (version: number, state: unknown) => JSON.stringify({ version, state })
    /** Hydrates a new store; fails instead of hanging when hydration never finishes. */
    async function hydrate(storage?: Parameters<typeof createAppStore>[0]) {
      const store = createAppStore(storage)
      stores.push(store)
      const timeout = new Promise<'hangs'>((r) => setTimeout(() => r('hangs'), 1000))
      expect(await Promise.race([whenHydrated(store).then(() => 'hydrated'), timeout])).toBe('hydrated')
      return store
    }
    /** Raw values kept aside under `<key>.corrupt.<time>`. */
    async function asideCopies() {
      const ks = (await keys()).map(String).filter((k) => k.startsWith(`${STORAGE_KEY}.corrupt`))
      expect(ks.every((k) => /\.corrupt\.\d+$/.test(k))).toBe(true)
      return Promise.all(ks.map((k) => get<string>(k)))
    }
    /** Storage that logs every write and holds the `.corrupt` write until `release()`. */
    function spyStorage() {
      const log: string[] = []
      let release!: () => void
      const held = new Promise<void>((r) => (release = r))
      const storage = {
        ...idbStorage,
        setItem: async (name: string, value: string) => {
          const aside = name.includes('.corrupt')
          log.push(`${aside ? 'aside' : 'main'} start`)
          if (aside) await held
          await idbStorage.setItem(name, value)
          log.push(`${aside ? 'aside' : 'main'} done`)
        },
        removeItem: async (name: string) => {
          log.push('remove')
          await idbStorage.removeItem(name)
        },
      }
      return { storage, log, release }
    }
    let errors: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
      errors = vi.spyOn(console, 'error').mockImplementation(() => {})
      throwInFillTotals.on = false
    })
    afterEach(() => errors.mockRestore())

    it.each([
      ['a current-version state with a bad shape', () => envelope(SCHEMA_VERSION, payload({ foodLogs: {} }))],
      ['an older state with a bad shape (migration fails)', () => envelope(3, oldBroken)],
      ['a value that is not JSON', () => '{"version":'],
    ])('%s: the raw value is kept aside before the empty start replaces it', async (_name, raw) => {
      const stored = raw()
      await set(STORAGE_KEY, stored)
      const store = await hydrate()
      expect(store.getState()).toMatchObject({ initialized: false, foodLogs: [], days: {} })
      expect(store.getState().storageBlocked).toBeUndefined()
      expect(typeof store.getState().restoreBackup).toBe('function')
      expect(await asideCopies()).toEqual([stored]) // raw string with its envelope, already there when hydration finishes
      await store.flushPersist()
      expect(JSON.parse((await get<string>(STORAGE_KEY))!)).toMatchObject({ version: SCHEMA_VERSION, state: { initialized: false } })
      // The next start finds the empty state: no second copy.
      await hydrate()
      expect(await asideCopies()).toEqual([stored])
    })

    it('an older state that migrates is loaded and written back at the current version (control)', async () => {
      await set(STORAGE_KEY, envelope(3, { ...payload({}), schemaVersion: 3 }))
      const store = await hydrate()
      expect(store.getState()).toMatchObject({ initialized: true })
      expect(store.getState().storageBlocked).toBeUndefined()
      await store.flushPersist()
      expect(JSON.parse((await get<string>(STORAGE_KEY))!)).toMatchObject({ version: SCHEMA_VERSION, state: { initialized: true } })
      expect(await asideCopies()).toEqual([])
    })

    it('the same older state, failing while loading after the migration (day totals), takes the same path', async () => {
      const stored = envelope(3, { ...payload({}), schemaVersion: 3 })
      await set(STORAGE_KEY, stored)
      throwInFillTotals.on = true
      const store = await hydrate()
      expect(store.getState()).toMatchObject({ initialized: false })
      expect(store.getState().storageBlocked).toBeUndefined()
      expect(await asideCopies()).toEqual([stored])
    })

    it('an earlier copy aside does not stop the original from being kept (unique keys)', async () => {
      await set(`${STORAGE_KEY}.corrupt`, 'earlier fixed key')
      await set(`${STORAGE_KEY}.corrupt.1`, 'earlier')
      const stored = envelope(SCHEMA_VERSION, payload({ foodLogs: {} }))
      await set(STORAGE_KEY, stored)
      await hydrate()
      const ks = (await keys()).map(String).filter((k) => /\.corrupt\.\d+$/.test(k) && k !== `${STORAGE_KEY}.corrupt.1`)
      expect(await Promise.all(ks.map((k) => get<string>(k)))).toEqual([stored])
    })

    it.each([
      ['a current-version state with a bad shape', () => envelope(SCHEMA_VERSION, payload({ foodLogs: {} }))],
      ['an older state with a bad shape', () => envelope(3, oldBroken)],
      ['an older state that fails after migrating', () => envelope(3, { ...payload({}), schemaVersion: 3 })],
    ])('%s: no main-key write starts before the copy aside is written', async (name, raw) => {
      throwInFillTotals.on = name.includes('after migrating')
      await set(STORAGE_KEY, raw())
      const { storage, log, release } = spyStorage()
      const store = createAppStore(storage)
      stores.push(store)
      store.getState().updateSettings({ proteinGPerKg: 2 }) // a change before hydration finished
      await vi.waitFor(() => expect(log).toEqual(['aside start']))
      await new Promise((r) => setTimeout(r, 30)) // the held copy keeps every main-key write waiting
      expect(log).toEqual(['aside start'])
      release()
      await whenHydrated(store)
      await store.flushPersist()
      expect(log.slice(0, 3)).toEqual(['aside start', 'aside done', 'main start'])
    })

    it.each([
      ['a current-version state', () => envelope(SCHEMA_VERSION, payload({ foodLogs: {} }))],
      ['an older state', () => envelope(3, oldBroken)],
    ])('%s: when keeping it aside fails, the stored state stays untouched (blocked, no writes)', async (_name, raw) => {
      const stored = raw()
      await set(STORAGE_KEY, stored)
      const failingAside = {
        ...idbStorage,
        setItem: (name: string, value: string) => (name.includes('.corrupt') ? Promise.reject(new Error('quota')) : idbStorage.setItem(name, value)),
      }
      const store = await hydrate(failingAside)
      expect(store.getState().storageBlocked).toBe('aside-failed')
      store.getState().updateSettings({ proteinGPerKg: 2 })
      store.getState().reset()
      await store.flushPersist()
      expect(await get<string>(STORAGE_KEY)).toBe(stored)
    })

    it('when reading the stored state fails: blocked (read-failed), hydration finishes, nothing is written', async () => {
      const stored = envelope(SCHEMA_VERSION, payload({}))
      await set(STORAGE_KEY, stored)
      const failingRead = { ...idbStorage, getItem: () => Promise.reject(new Error('IndexedDB unavailable')) }
      const store = await hydrate(failingRead)
      expect(store.getState().storageBlocked).toBe('read-failed')
      store.getState().updateSettings({ proteinGPerKg: 2 })
      store.getState().reset()
      await store.flushPersist()
      expect(await get<string>(STORAGE_KEY)).toBe(stored)
      expect(await asideCopies()).toEqual([])
    })

    it.each([
      ['a newer envelope and schema', SCHEMA_VERSION + 1, { ...payload({}), schemaVersion: SCHEMA_VERSION + 1 }],
      ['a newer envelope around a current-looking state', SCHEMA_VERSION + 1, payload({})],
      ['a current envelope around a newer state', SCHEMA_VERSION, { ...payload({}), schemaVersion: SCHEMA_VERSION + 1 }],
      ['an older envelope around a newer state', 3, { ...payload({}), schemaVersion: SCHEMA_VERSION + 1 }],
    ])('%s (after a downgrade): blocked, never loaded, stored state untouched', async (_name, version, state) => {
      const stored = envelope(version, state)
      await set(STORAGE_KEY, stored)
      const store = await hydrate()
      expect(store.getState()).toMatchObject({ storageBlocked: 'newer-version', initialized: false })
      store.getState().updateSettings({ proteinGPerKg: 2 })
      await store.flushPersist()
      expect(await get<string>(STORAGE_KEY)).toBe(stored)
      expect(await asideCopies()).toEqual([])
    })
  })

  // A state already at the current schema version used to skip migrate, so its entry times were never normalised.
  it('entry times of a current-version stored state are normalised on load', async () => {
    const food = { id: 'f1', name: 'Oats', logCount: 0, lastLogged: '2026-11-04', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
    const foodLogs = [
      { ...entryFromFood(food, 100, '2026-11-04', '08:00', 'a'), time: '8:05' },
      { ...entryFromFood(food, 50, '2026-11-04', '08:00', 'b'), time: '25:00' },
    ]
    const days = {
      '2026-11-04': { date: '2026-11-04', scaleWeight: null, steps: null, calories: 570, protein: null, carbs: null, fat: null, isPartial: false },
    }
    await set(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, state: payload({ foodLogs, days }) }))
    const s = await freshStore()
    expect(s.getState().foodLogs.map((l) => l.time)).toEqual(['08:05', null])
  })

  // A write queued before hydration finished would carry the empty start (plus the change) over the real data.
  it('a change before hydration finishes never overwrites the stored data', async () => {
    const a = await freshStore()
    a.getState().completeOnboarding(onboarding)
    await a.flushPersist()
    const b = createAppStore()
    stores.push(b)
    b.getState().updateSettings({ proteinGPerKg: 1.6 }) // before hydration
    await b.flushPersist()
    await whenHydrated(b)
    await b.flushPersist()
    expect(b.getState()).toMatchObject({ initialized: true, source: 'onboarding' })
    await new Promise((r) => setTimeout(r, 400)) // past the write batching
    expect(JSON.parse((await get<string>(STORAGE_KEY))!).state).toMatchObject({ initialized: true, source: 'onboarding' })
  })

  it('a stored state with the removed settings introSeen / dashboardPage still hydrates', async () => {
    const settings = { ...createEmptyData().settings, introSeen: false, dashboardPage: 2, proteinGPerKg: 1.8 }
    await set(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, state: payload({ settings }) }))
    const s = await freshStore()
    expect(s.getState()).toMatchObject({ initialized: true, settings: { proteinGPerKg: 1.8 } })
  })

  it('applyRemote keeps the updatedAt the syncer decided (no second clamp)', async () => {
    const s = await freshStore()
    const far = Date.now() + 2 * 24 * 60 * 60 * 1000
    s.getState().applyRemote({ ...createEmptyData(), initialized: true, updatedAt: far })
    expect(s.getState().updatedAt).toBe(far)
  })
})
