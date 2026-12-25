import { describe, expect, it } from 'vitest'
import {
  applySettings,
  buildDayGrid,
  clampUpdatedAt,
  createEmptyData,
  hasAppDataShape,
  MAX_FUTURE_MS,
  type AppData,
  DEVICE_LOCAL_SETTINGS,
  deriveSeries,
  emptyDay,
  fromPortable,
  initFromDataset,
  initFromOnboarding,
  toPortable,
  upsertDay,
} from './appState'
import type { ImportedDataset } from './types'
import { mergeStates } from './syncMerge'
import { hourOf } from './foodLog'

const onboarding = {
  sex: 'male' as const,
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activity: 'moderate' as const,
  goalRatePctPerWeek: -0.5,
  date: '2026-11-04',
}

describe('initialization paths', () => {
  it('starts empty, local-only', () => {
    const d = createEmptyData()
    expect(d.initialized).toBe(false)
    expect(d.settings.syncMode).toBe('local')
    expect(d.settings.serverUrl).toBe('/api')
  })

  it('onboarding sets a Mifflin-St Jeor start TDEE, first weigh-in and targets', () => {
    const d = initFromOnboarding(createEmptyData(), onboarding, 123)
    expect(d).toMatchObject({ initialized: true, source: 'onboarding', startDate: '2026-11-04', initialTdee: 2759, updatedAt: 123 })
    expect(d.days['2026-11-04'].scaleWeight).toBe(80)
    expect(d.targets).toMatchObject({ kcal: 2330, proteinG: 176, setOn: '2026-11-04' }) // 2759 − 428.6
    expect(d.settings.goalRatePctPerWeek).toBe(-0.5)
  })

  it('dataset import carries over the imported start trend & expenditure', () => {
    const ds: ImportedDataset = {
      version: 1,
      meta: { sources: [], cutoffDate: null, startDate: '2024-04-10', endDate: '2024-04-11', dayCount: 2, foodLogCount: 0, foodCount: 0 },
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
        { date: '2024-04-11', scaleWeight: null, steps: 8000, calories: 2000, protein: 150, carbs: 200, fat: 60, isPartial: false },
      ],
      foodLogs: [],
      foods: [],
    }
    const base = { ...createEmptyData(), settings: { ...createEmptyData().settings, syncMode: 'server' as const } }
    const d = initFromDataset(base, ds, 'dev-seed', 5)
    expect(d).toMatchObject({ initialized: true, source: 'dev-seed', startDate: '2024-04-10', initialTdee: 3120, initialTrendWeight: 82.89 })
    expect(Object.keys(d.days)).toEqual(['2024-04-10', '2024-04-11'])
    expect(d.settings.syncMode).toBe('server') // settings survive an import
  })

  it('estimates the start TDEE from logged calories when the export has no Expenditure sheet', () => {
    const ds = {
      version: 1,
      meta: { startDate: '2024-01-01' },
      days: [{ date: '2024-01-01', scaleWeight: 80, steps: null, calories: 2400, protein: null, carbs: null, fat: null, isPartial: false }],
      foodLogs: [],
      foods: [],
    } as unknown as ImportedDataset
    expect(initFromDataset(createEmptyData(), ds, 'file-import').initialTdee).toBe(2400)
  })
})

describe('day grid & derived series', () => {
  it('upsertDay creates days, extends startDate backwards and bumps updatedAt', () => {
    let d = initFromOnboarding(createEmptyData(), onboarding, 1)
    d = upsertDay(d, '2026-11-06', { scaleWeight: 79.5 }, 2)
    d = upsertDay(d, '2026-11-02', { steps: 9000 }, 3)
    expect(d.startDate).toBe('2026-11-02')
    expect(d.updatedAt).toBe(3)
    expect(buildDayGrid(d, '2026-11-06').map((x) => x.date)).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'])
  })

  it('deriveSeries runs trend + expenditure over the grid', () => {
    const d = initFromOnboarding(createEmptyData(), onboarding, 1)
    const s = deriveSeries(d, '2026-11-10')
    expect(s.grid).toHaveLength(7)
    expect(s.trendWeight.at(-1)).toBe(80)
    expect(s.baseTdee.every((v) => v === 2759)).toBe(true) // no logging → frozen
  })
})

describe('applySettings', () => {
  const base = () => initFromOnboarding(createEmptyData(), onboarding, 100)

  it('a device-local patch changes the settings but not updatedAt', () => {
    const d = applySettings(base(), { syncMode: 'server', serverUrl: 'http://pi/api', syncToken: 't', theme: 'navy' }, 200)
    expect(d.settings).toMatchObject({ syncMode: 'server', serverUrl: 'http://pi/api', syncToken: 't', theme: 'navy', proteinGPerKg: 2.2 })
    expect(d.updatedAt).toBe(100)
  })

  it('a patch with one synced key bumps updatedAt', () => {
    const d = applySettings(base(), { theme: 'navy', proteinGPerKg: 2 }, 200)
    expect(d.settings).toMatchObject({ theme: 'navy', proteinGPerKg: 2 })
    expect(d.updatedAt).toBe(200)
  })

  it('another daily-weight choice re-picks days with several weigh-ins; the same choice keeps the days', () => {
    const readings = [
      { at: '07:00', kg: 80 },
      { at: '21:00', kg: 82 },
    ]
    const d0 = { ...base(), days: { '2026-11-05': { ...emptyDay('2026-11-05'), scaleWeight: 80, weighIns: readings } } }
    const last = applySettings(d0, { weightDaily: 'last' }, 200)
    expect(last.days['2026-11-05'].scaleWeight).toBe(82)
    expect(applySettings(last, { weightDaily: 'last' }, 300).days).toBe(last.days)
    expect(applySettings(d0, { proteinGPerKg: 2 }, 200).days).toBe(d0.days)
  })
})

describe('portable payloads (backup / sync)', () => {
  it('never exports device-local sync settings', () => {
    const d = createEmptyData()
    d.settings = { ...d.settings, syncMode: 'server', serverUrl: 'http://pi:8787/api', syncToken: 'secret' }
    const p = toPortable(d)
    expect(p.settings).not.toHaveProperty('syncToken')
    expect(p.settings).not.toHaveProperty('syncMode')
    expect(p.settings).not.toHaveProperty('serverUrl')
    expect(p.settings.proteinGPerKg).toBe(2.2)
  })

  it('keeps the logging shortcuts on this device (scan to plate, automatic online search)', () => {
    expect(DEVICE_LOCAL_SETTINGS).toContain('scanToPlate')
    expect(DEVICE_LOCAL_SETTINGS).toContain('autoOnlineSearch')
    const d = createEmptyData()
    d.settings = { ...d.settings, scanToPlate: true, autoOnlineSearch: true }
    const p = toPortable(d)
    expect(p.settings).not.toHaveProperty('scanToPlate')
    expect(p.settings).not.toHaveProperty('autoOnlineSearch')
    const local = createEmptyData()
    local.settings = { ...local.settings, scanToPlate: true }
    const merged = fromPortable(local, { ...d, settings: { ...d.settings, scanToPlate: false, autoOnlineSearch: true } })
    expect(merged.settings.scanToPlate).toBe(true)
    expect(merged.settings.autoOnlineSearch).toBeUndefined()
  })

  it('never exports or syncs the AI settings', () => {
    const ai = { enabled: true, baseUrl: 'https://openrouter.ai/api/v1', model: 'm', route: 'direct' as const, consentAt: 1 }
    const local = createEmptyData()
    local.settings = { ...local.settings, ai }
    expect(toPortable(local).settings).not.toHaveProperty('ai')
    expect(JSON.stringify(toPortable(local))).not.toContain('openrouter')
    // Sync: the remote side's AI settings never arrive, this device's stay
    const remote = createEmptyData()
    remote.settings = { ...remote.settings, ai: { enabled: false, model: 'other' } }
    remote.updatedAt = local.updatedAt + 1000
    const merged = mergeStates(null, local, remote).data
    expect(merged.settings.ai).toEqual(ai)
    const fresh = mergeStates(null, createEmptyData(), remote).data
    expect(fresh.settings.ai).toBeUndefined()
  })

  it('keeps this device’s sync settings when importing a payload', () => {
    const local = createEmptyData()
    local.settings = { ...local.settings, syncMode: 'server', syncToken: 'mine' }
    const remote = { ...toPortable(initFromOnboarding(createEmptyData(), onboarding, 99)) }
    const merged = fromPortable(local, remote)
    expect(merged.settings).toMatchObject({ syncMode: 'server', syncToken: 'mine', goalRatePctPerWeek: -0.5 })
    expect(merged.updatedAt).toBe(99)
    expect(() => fromPortable(local, { foo: 1 } as never)).toThrow()
  })

  it('copies only known data keys (an unknown key cannot overwrite a store action)', () => {
    const incoming = { ...createEmptyData(), updatedAt: 5, restoreBackup: 1, __proto__x: 2 } as unknown as AppData
    const merged = fromPortable(createEmptyData(), incoming) as unknown as Record<string, unknown>
    expect(merged).not.toHaveProperty('restoreBackup')
    expect(merged).not.toHaveProperty('__proto__x')
    expect(Object.keys(merged).sort()).toEqual(Object.keys(createEmptyData()).sort())
  })

  it('clamps an updatedAt more than a day ahead to now; keeps values within the tolerance', () => {
    const now = 1_000_000
    expect(fromPortable(createEmptyData(), { ...createEmptyData(), updatedAt: 1e300 }, now).updatedAt).toBe(now)
    expect(clampUpdatedAt({ updatedAt: now + MAX_FUTURE_MS + 1 }, now).updatedAt).toBe(now)
    expect(clampUpdatedAt({ updatedAt: now + MAX_FUTURE_MS }, now).updatedAt).toBe(now + MAX_FUTURE_MS)
    expect(fromPortable(createEmptyData(), { ...createEmptyData(), updatedAt: 42 }, now).updatedAt).toBe(42)
  })
})

describe('hasAppDataShape', () => {
  const ok = () => ({ ...createEmptyData(), updatedAt: 1 }) as Record<string, unknown>

  it('accepts empty and real data (optional keys may be absent)', () => {
    expect(hasAppDataShape(ok())).toBe(true)
    expect(hasAppDataShape(initFromOnboarding(createEmptyData(), onboarding, 1))).toBe(true)
    expect(hasAppDataShape({ updatedAt: 1, days: {} })).toBe(true)
    expect(hasAppDataShape({ ...ok(), deleted: { foodLogs: { a: 1 } } })).toBe(true)
  })

  it('rejects malformed shapes', () => {
    const bad: Record<string, unknown>[] = [
      { foodLogs: {} },
      { foods: null },
      { meals: 'x' },
      { goals: [1] },
      { checkIns: [null] },
      { settings: 'x' },
      { settings: null },
      { deleted: [] },
      { deleted: { foods: 1 } },
      { profile: 'x' },
      { targets: [] },
      { days: [] },
      { days: { '2026-11-01': 5 } },
      { updatedAt: Number.NaN },
      { updatedAt: Number.POSITIVE_INFINITY },
      { updatedAt: '1' },
    ]
    for (const patch of bad) expect(hasAppDataShape({ ...ok(), ...patch }), JSON.stringify(patch)).toBe(false)
  })
})

describe('entry times at the data boundary (time is HH:MM or null)', () => {
  // Raw value → stored value. Valid times stay; "7:05" is unambiguous and gets its leading zero.
  const cases: [unknown, string | null][] = [
    ['', null],
    ['   ', null],
    ['7:05', '07:05'],
    ['07:05', '07:05'],
    ['00:00', '00:00'],
    ['23:59', '23:59'],
    ['24:00', null],
    ['12:60', null],
    ['ab:cd', null],
    ['07:05:30', null],
    ['1205', null],
    ['7:5', null],
    [' 07:05', null],
    [705, null],
    [null, null],
    [undefined, null],
  ]
  const entry = (time: unknown, id = 'e') => ({
    id,
    date: '2026-11-01',
    time,
    foodName: 'X',
    servingSize: null,
    servingQty: 1,
    servingWeightG: 100,
    calories: 100,
    protein: 1,
    fat: 1,
    carbs: 1,
  })
  const withLogs = (logs: unknown[]) => ({ ...createEmptyData(), updatedAt: 5, foodLogs: logs }) as unknown as AppData

  it('fromPortable (backup restore, sync pull, undo checkpoint) stores only HH:MM or null', () => {
    const out = fromPortable(createEmptyData(), withLogs(cases.map(([t], i) => entry(t, `e${i}`))))
    expect(out.foodLogs.map((l) => l.time)).toEqual(cases.map(([, want]) => want))
  })

  it('a missing time key becomes null', () => {
    const { time: _t, ...noTime } = entry('12:00')
    expect(fromPortable(createEmptyData(), withLogs([noTime])).foodLogs[0].time).toBeNull()
  })

  it('every stored time reads the same hour in the timeline and in the entry actions', () => {
    const out = fromPortable(createEmptyData(), withLogs(cases.map(([t], i) => entry(t, `e${i}`))))
    for (const { time } of out.foodLogs) {
      // Journal timeline (lib/foodLog hourOf) vs. the copies in edit / "Where to?" / duplicate / hour sheet.
      expect(hourOf(time), String(time)).toBe(Number((time ?? '12:00').slice(0, 2)))
    }
  })

  it('dataset import and dev seed normalise entry times', () => {
    const ds = {
      version: 1,
      meta: { startDate: '2026-11-01' },
      days: [],
      foodLogs: [entry('', 'a'), entry('7:05', 'b'), entry('18:30', 'c')],
      foods: [],
    } as unknown as ImportedDataset
    expect(initFromDataset(createEmptyData(), ds, 'dev-seed').foodLogs.map((l) => l.time)).toEqual([null, '07:05', '18:30'])
  })

  it('leaves valid entries untouched (same objects)', () => {
    const logs = [entry('08:15', 'a'), entry(null, 'b')]
    const out = fromPortable(createEmptyData(), withLogs(logs))
    expect(out.foodLogs[0]).toBe(logs[0])
    expect(out.foodLogs[1]).toBe(logs[1])
  })
})

it('a note before the start leaves the start (and so trend and expenditure) alone; a weigh-in moves it', () => {
  const d = { ...createEmptyData(), startDate: '2026-12-01' }
  const noted = upsertDay(d, '2026-11-20', { note: 'sick' })
  expect(noted.startDate).toBe('2026-12-01')
  expect(noted.days['2026-11-20'].note).toBe('sick')
  expect(upsertDay(noted, '2026-11-20', { scaleWeight: 80 }).startDate).toBe('2026-11-20')
})
