import { describe, expect, it } from 'vitest'
import { createEmptyData, fromPortable, initFromOnboarding, toPortable, upsertDay, type AppData, type Settings } from './appState'
import { addLogs, deleteLogs, entryFromFood, upsertFood } from './foodLog'
import { upsertMeal } from './meals'
import { migrateAppData } from './migrations'
import { recordDeletions } from './syncMerge'
import type { FoodItem } from './types'

/**
 * Golden tests for what leaves the device (backup file, sync payload). The expected key lists are written out
 * on purpose: deriving them from DEVICE_LOCAL_SETTINGS or createEmptyData() would only test the code against itself.
 */

const oats: FoodItem = { id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-01', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }

/** Device-local settings, written out (see above). */
const DEVICE_LOCAL = [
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
] as const

/** Every Settings key set (Required: a new key fails tsc here until it is sorted into synced or device-local). */
const fullSettings = (deviceTag: string): Required<Settings> => ({
  // synced
  goalRatePctPerWeek: -0.5,
  proteinGPerKg: 2.0,
  fatCalorieShare: 0.3,
  algorithm: { rho: 6000 },
  referenceSex: 'female',
  energyUnit: 'kJ',
  weightDaily: 'avg',
  unitSystem: 'imperial',
  waterEnabled: true,
  waterGoalMl: 2500,
  manualTargets: { kcal: 2000, protein: 150, fat: 60 } as unknown as Required<Settings>['manualTargets'],
  program: { highDays: [5, 6], extraKcal: 300 } as unknown as Required<Settings>['program'],
  dietBreak: { until: '2026-12-01', resumeRate: -0.5 } as unknown as Required<Settings>['dietBreak'],
  weeklyReportSeen: '2026-11-09',
  checkInWeekday: 0,
  overviewLayout: { sections: [{ id: 'body', hidden: true, cards: [{ id: 'steps' }] }] },
  // device-local: every value differs between the two devices, so a leaked key shows in the round trip
  ...deviceLocal(deviceTag === 'phone', deviceTag),
})

function deviceLocal(p: boolean, deviceTag: string): Pick<Required<Settings>, (typeof DEVICE_LOCAL)[number]> {
  return {
    syncMode: p ? 'server' : 'local',
    serverUrl: `http://${deviceTag}/api`,
    syncToken: `token-${deviceTag}`,
    lastBackupAt: p ? 1 : 11,
    backupReminderSnoozedUntil: p ? 2 : 12,
    autoBackupFolder: `folder-${deviceTag}`,
    autoBackupLastAt: p ? 3 : 13,
    healthEnabled: p,
    healthLastSyncAt: p ? 4 : 14,
    reminders: { weighIn: deviceTag } as unknown as Required<Settings>['reminders'],
    language: p ? 'de' : 'en',
    theme: p ? 'navy' : 'sand',
    colors: { dark: { accent: p ? '#112233' : '#445566' } },
    healthReadNutrition: p,
    healthWriteNutrition: p,
    healthWrittenMemo: { '2026-11-01': deviceTag },
    showAllHours: p,
    pinMacros: p,
    keyboard: p ? 'system' : 'app',
    dismissedActions: { date: '2026-11-16', ids: [deviceTag] } as unknown as Required<Settings>['dismissedActions'],
    scanToPlate: p,
    autoOnlineSearch: p,
    ai: { enabled: p, baseUrl: `https://${deviceTag}.example/v1`, consentAt: p ? 5 : 15 },
  }
}

/** A state with every top-level key filled, incl. a meal and a deletion mark. */
function fullState(deviceTag: string): AppData {
  let d = initFromOnboarding(
    createEmptyData(),
    { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'light', goalRatePctPerWeek: -0.5, date: '2026-11-01' },
    10,
  )
  d = upsertFood(d, oats, 11)
  d = addLogs(d, [entryFromFood(oats, 100, '2026-11-02', '08:00', 'e1'), entryFromFood(oats, 50, '2026-11-03', '08:00', 'e2')], 12)
  d = recordDeletions(d, deleteLogs(d, ['e2'], 13), 13)
  d = upsertMeal(d, { id: 'm1', name: 'Breakfast', items: [], logCount: 0, lastLogged: null }, 14)
  d = upsertDay(d, '2026-11-04', { scaleWeight: 79.4, steps: 9000 }, 15)
  d = {
    ...d,
    checkIns: [{ date: '2026-11-08', prevBasis: null, basis: { tdee: 2500, trendWeight: 79.8, goalRate: -0.5 } } as unknown as AppData['checkIns'][number]],
    settings: fullSettings(deviceTag),
  }
  return d
}

describe('toPortable key sets', () => {
  it('keeps every top-level data key', () => {
    expect(Object.keys(toPortable(fullState('phone'))).sort()).toEqual(
      [
        'checkIns',
        'days',
        'deleted',
        'foodLogs',
        'foods',
        'goals',
        'initialTdee',
        'initialTrendWeight',
        'initialized',
        'meals',
        'profile',
        'schemaVersion',
        'settings',
        'source',
        'startDate',
        'targets',
        'updatedAt',
      ].sort(),
    )
  })

  it('keeps exactly the synced settings', () => {
    expect(Object.keys(toPortable(fullState('phone')).settings).sort()).toEqual(
      [
        'algorithm',
        'checkInWeekday',
        'dietBreak',
        'energyUnit',
        'fatCalorieShare',
        'goalRatePctPerWeek',
        'manualTargets',
        'overviewLayout',
        'program',
        'proteinGPerKg',
        'referenceSex',
        'unitSystem',
        'waterEnabled',
        'waterGoalMl',
        'weeklyReportSeen',
        'weightDaily',
      ].sort(),
    )
  })

  it('old leftover settings (introSeen, dashboardPage) still load and now travel as unknown keys', () => {
    // Both fields were removed from Settings; a state or backup that still has them must load unchanged.
    const old = { ...fullState('phone'), settings: { ...fullSettings('phone'), introSeen: true, dashboardPage: 1 } }
    const migrated = migrateAppData(JSON.parse(JSON.stringify(old)))
    expect(migrated.settings).toMatchObject({ introSeen: true, dashboardPage: 1 })
    // dashboardPage is no longer device-local: it goes out with backup / sync (nobody reads it).
    expect(toPortable(migrated).settings).toMatchObject({ introSeen: true, dashboardPage: 1 })
    expect(fromPortable(createEmptyData(), migrated).settings).toMatchObject({ introSeen: true, dashboardPage: 1 })
  })

  it('does not change its input', () => {
    const d = fullState('phone')
    const before = JSON.stringify(d)
    toPortable(d)
    expect(JSON.stringify(d)).toBe(before)
  })
})

describe('backup round trip (lib functions behind the store actions exportBackup / restoreBackup)', () => {
  // The store actions cannot be called from a lib test; this mirrors them with the lib functions they wrap:
  //   exportBackup  = toPortable(selectData(get()))  (then JSON.stringify into a file)
  //   restoreBackup = set({ ...incoming, deleted: incoming.deleted, source: 'backup', updatedAt: Date.now() })
  //                   with incoming = fromPortable(selectData(s), migrateAppData(payload))
  // zustand's set merges shallowly into the old state, hence `...local` first; `deleted` is always set.
  const NOW = 1_800_000_000_000
  const exportBackup = (d: AppData) => JSON.stringify(toPortable(d))
  const restoreBackup = (local: AppData, file: string): AppData => {
    const incoming = fromPortable(local, migrateAppData(JSON.parse(file)), NOW)
    return { ...local, ...incoming, deleted: incoming.deleted, source: 'backup', updatedAt: NOW }
  }
  const pick = (s: Settings) => Object.fromEntries(DEVICE_LOCAL.map((k) => [k, s[k]]))

  it('restores all data and keeps the restoring device its own device-local settings', () => {
    const phone = fullState('phone')
    const tablet = { ...createEmptyData(), settings: fullSettings('tablet') }
    const restored = restoreBackup(tablet, exportBackup(phone))
    const portable = toPortable(phone)
    expect(restored).toEqual({ ...portable, source: 'backup', updatedAt: NOW, settings: { ...portable.settings, ...pick(tablet.settings) } })
    expect(pick(restored.settings)).toEqual(pick(fullSettings('tablet')))
  })

  it('a device without device-local settings gets none from the backup', () => {
    const restored = restoreBackup(createEmptyData(), exportBackup(fullState('phone')))
    expect(restored.settings).toMatchObject({ syncMode: 'local', serverUrl: '/api', syncToken: '' })
    for (const k of DEVICE_LOCAL.filter((k) => !['syncMode', 'serverUrl', 'syncToken'].includes(k))) expect(restored.settings[k]).toBeUndefined()
  })

  it('deletion marks of the restoring device do not survive a backup without marks', () => {
    // Fixed (Befund Löschmarken nach Restore): a restore replaces the data, so `deleted` comes from the backup
    // (none here), like reset and applyRemote. The device's old marks could otherwise make a later sync drop
    // restored records.
    const { deleted: _d, ...noMarks } = fullState('phone')
    const tablet: AppData = { ...createEmptyData(), settings: fullSettings('tablet'), deleted: { foods: { old: 7 } } }
    const restored = restoreBackup(tablet, exportBackup(noMarks as AppData))
    expect(restored.deleted).toBeUndefined()
  })

  it('export → restore → export gives the same file', () => {
    const file = exportBackup(fullState('phone'))
    const again = exportBackup({ ...restoreBackup(createEmptyData(), file), source: 'onboarding', updatedAt: 15 })
    expect(JSON.parse(again)).toEqual(JSON.parse(file))
  })
})
