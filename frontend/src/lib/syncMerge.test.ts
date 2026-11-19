import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay, type AppData } from './appState'
import { addLogs, deleteLogs, entryFromFood, scaleEntry, updateLog, upsertFood } from './foodLog'
import { removeMeal, upsertMeal } from './meals'
import { DELETION_MARK_MS, mergeStates, recordDeletions } from './syncMerge'
import type { FoodItem } from './types'

const oats: FoodItem = { id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-01', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
const skyr: FoodItem = { id: 'skyr', name: 'Skyr', logCount: 0, lastLogged: '2026-11-01', per100g: { calories: 63, protein: 11, carbs: 4, fat: 0.2 } }

/** An amount edit in grams on one device. */
const updateLogGrams = (data: AppData, id: string, grams: number, now: number) => updateLog(data, id, (e) => scaleEntry(e, grams), now)

/** Both devices start from this synced state. */
function base(): AppData {
  let d = initFromOnboarding(
    createEmptyData(),
    { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'light', goalRatePctPerWeek: 0, date: '2026-11-01' },
    10,
  )
  d = upsertFood(d, oats, 11)
  d = addLogs(d, [entryFromFood(oats, 100, '2026-11-02', '08:00', 'e1'), entryFromFood(oats, 50, '2026-11-03', '08:00', 'e2')], 12)
  return d
}

describe('three-way sync merge', () => {
  it('keeps changes from both devices on different records', () => {
    const b = base()
    const phone = addLogs(upsertDay(b, '2026-11-04', { scaleWeight: 79.4 }, 20), [entryFromFood(oats, 30, '2026-11-04', '07:00', 'p1')], 21)
    const laptop = upsertFood(addLogs(b, [entryFromFood(skyr, 200, '2026-11-02', '12:00', 'l1')], 30), skyr, 31)
    const { data, conflicts } = mergeStates(b, phone, laptop, 100)
    expect(conflicts).toBe(0)
    expect(data.foodLogs.map((l) => l.id).sort()).toEqual(['e1', 'e2', 'l1', 'p1'])
    expect(data.days['2026-11-04'].scaleWeight).toBe(79.4)
    expect(data.foods.map((f) => f.id)).toEqual(['oats', 'skyr'])
    expect(data.days['2026-11-02'].calories).toBe(380 + 126) // totals follow the merged entries
    expect(data.days['2026-11-04'].calories).toBe(114)
    expect(data.updatedAt).toBe(100)
  })

  it('applies deletions from either side (no tombstones needed)', () => {
    const b = base()
    const phone = deleteLogs(b, ['e1'], 20)
    const laptop = addLogs(b, [entryFromFood(skyr, 100, '2026-11-05', '12:00', 'l1')], 30)
    const { data } = mergeStates(b, phone, laptop, 100)
    expect(data.foodLogs.map((l) => l.id).sort()).toEqual(['e2', 'l1'])
    expect(data.days['2026-11-02'].calories).toBeNull()
  })

  it('a record changed on both sides: the newer device wins, and it is counted', () => {
    const b = base()
    const phone = updateLogGrams(b, 'e1', 60, 20)
    const laptop = updateLogGrams(b, 'e1', 80, 30) // newer
    const { data, conflicts } = mergeStates(b, phone, laptop, 100)
    expect(data.foodLogs.find((l) => l.id === 'e1')!.calories).toBe(304)
    expect(conflicts).toBe(1)
    expect(mergeStates(b, laptop, phone, 100).data.foodLogs.find((l) => l.id === 'e1')!.calories).toBe(304) // symmetric
  })

  it('merges synced settings per field and never touches device-local ones', () => {
    const b = base()
    const phone = { ...b, settings: { ...b.settings, proteinGPerKg: 2.0, syncMode: 'server' as const, serverUrl: 'http://pi/api' }, updatedAt: 20 }
    const laptop = { ...b, settings: { ...b.settings, fatCalorieShare: 0.3, serverUrl: 'http://other/api' }, updatedAt: 30 }
    const { data } = mergeStates(b, phone, laptop, 100)
    expect(data.settings).toMatchObject({ proteinGPerKg: 2.0, fatCalorieShare: 0.3, syncMode: 'server', serverUrl: 'http://pi/api' })
  })

  it('without a base (first sync) keeps everything from both sides', () => {
    const b = base()
    const phone = addLogs(b, [entryFromFood(oats, 30, '2026-11-04', '07:00', 'p1')], 20)
    const laptop = upsertMeal(
      addLogs(createEmptyData(), [entryFromFood(skyr, 100, '2026-10-30', '12:00', 'l1')], 30),
      { id: 'm', name: 'M', items: [], logCount: 0, lastLogged: null },
      31,
    )
    const { data } = mergeStates(null, phone, { ...laptop, initialized: true }, 100)
    expect(data.foodLogs.map((l) => l.id).sort()).toEqual(['e1', 'e2', 'l1', 'p1'])
    expect(data.meals.map((m) => m.id)).toEqual(['m'])
    expect(data.startDate).toBe('2026-10-30')
    expect(data.profile).toEqual(phone.profile)
  })

  it('nothing changed remotely → the local state comes back unchanged', () => {
    const b = base()
    const phone = addLogs(b, [entryFromFood(oats, 30, '2026-11-04', '07:00', 'p1')], 20)
    const { data, conflicts } = mergeStates(b, phone, b, 100)
    expect({ ...data, updatedAt: 0 }).toEqual({ ...phone, updatedAt: 0 })
    expect(conflicts).toBe(0)
  })
})

describe('two-device scenario (whole merged state)', () => {
  /** Logs, foods, meals, settings and deletion marks changed on both devices since the last sync. */
  function scenario() {
    const b = upsertMeal(base(), { id: 'mb', name: 'Breakfast', items: [], logCount: 0, lastLogged: null }, 13)
    // Phone: new entry, deletes e1, changes e2, saves a meal, synced + device-local settings.
    let phone = addLogs(b, [entryFromFood(oats, 30, '2026-11-04', '07:00', 'p1')], 20)
    phone = recordDeletions(phone, deleteLogs(phone, ['e1'], 21), 21)
    phone = updateLogGrams(phone, 'e2', 60, 22)
    phone = upsertMeal(phone, { id: 'mp', name: 'Snack', items: [], logCount: 0, lastLogged: null }, 23)
    phone = upsertDay(phone, '2026-11-04', { scaleWeight: 79.4, steps: 9000 }, 24)
    phone = { ...phone, settings: { ...phone.settings, proteinGPerKg: 2.0, syncMode: 'server', serverUrl: 'http://pi/api' } }
    // Laptop (newer): new food and entry, also changes e2, deletes the base meal, another synced setting.
    let laptop = upsertFood(b, skyr, 30)
    laptop = addLogs(laptop, [entryFromFood(skyr, 200, '2026-11-02', '12:00', 'l1')], 31)
    laptop = updateLogGrams(laptop, 'e2', 80, 32)
    laptop = recordDeletions(laptop, removeMeal(laptop, 'mb', 33), 33)
    laptop = { ...laptop, settings: { ...laptop.settings, fatCalorieShare: 0.3, serverUrl: 'http://other/api' }, updatedAt: 34 }
    return { b, phone, laptop }
  }
  const withoutUpdatedAt = ({ updatedAt: _u, ...rest }: AppData) => rest

  it('with a base (regular sync)', () => {
    const { b, phone, laptop } = scenario()
    const { data, conflicts } = mergeStates(b, phone, laptop, 100)
    expect(conflicts).toBe(1) // e2 changed on both sides
    expect(withoutUpdatedAt(data)).toMatchSnapshot()
  })

  it('without a base (first sync): deletion marks still hold', () => {
    const { phone, laptop } = scenario()
    const { data, conflicts } = mergeStates(null, phone, laptop, 100)
    expect(conflicts).toBe(0)
    // Current behaviour: without a base the newer device (laptop) wins every synced setting, so the phone's
    // proteinGPerKg 2.0 is lost on a first sync (the snapshot holds 2.2).
    expect(data.settings.proteinGPerKg).toBe(2.2)
    expect(withoutUpdatedAt(data)).toMatchSnapshot()
  })
})

describe('deletion marks', () => {
  it('records deleted entries, foods and meals, and clears the mark when one comes back', () => {
    const b = base()
    const deleted = recordDeletions(b, deleteLogs(b, ['e1'], 20), 20)
    expect(deleted.deleted).toEqual({ foodLogs: { e1: 20 } })
    // Undo brings the entry back: its mark goes.
    const back = recordDeletions(deleted, { ...b, deleted: deleted.deleted }, 30)
    expect(back.deleted).toBeUndefined()
    // Nothing deleted → the very same object.
    const same = upsertDay(b, '2026-11-04', { steps: 9000 }, 40)
    expect(recordDeletions(b, same, 40)).toBe(same)
  })

  it('drops marks after a year', () => {
    const b = base()
    const first = recordDeletions(b, deleteLogs(b, ['e1'], 20), 20)
    const later = recordDeletions(first, deleteLogs(first, ['e2'], 20 + DELETION_MARK_MS), 20 + DELETION_MARK_MS)
    expect(later.deleted).toEqual({ foodLogs: { e2: 20 + DELETION_MARK_MS } })
  })

  it('first sync without a base: an entry deleted on one device does not come back from the other', () => {
    const b = base()
    const phone = recordDeletions(b, deleteLogs(b, ['e1'], 20), 20) // deleted e1
    const oldTablet = addLogs(b, [entryFromFood(skyr, 100, '2026-11-05', '09:00', 't1')], 25) // never saw that
    const { data } = mergeStates(null, phone, oldTablet, 100)
    expect(data.foodLogs.map((l) => l.id).sort()).toEqual(['e2', 't1'])
    expect(data.deleted).toEqual({ foodLogs: { e1: 20 } })
    expect(data.days['2026-11-02'].calories).toBeNull() // the day total follows
  })

  it('with a base, an undone deletion stays undone on the other device', () => {
    const b = base()
    const deleted = recordDeletions(b, deleteLogs(b, ['e1'], 20), 20)
    const synced = mergeStates(b, deleted, b, 30).data // server now knows the deletion (and the mark)
    const undone = recordDeletions(synced, { ...b, deleted: synced.deleted, updatedAt: 40 }, 40)
    expect(undone.deleted).toBeUndefined()
    const { data } = mergeStates(synced, undone, synced, 50)
    expect(data.foodLogs.map((l) => l.id).sort()).toEqual(['e1', 'e2'])
    expect(data.deleted).toBeUndefined()
  })
})
