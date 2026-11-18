import { describe, expect, it } from 'vitest'
import { createEmptyData, emptyDay, initFromOnboarding, upsertDay } from './appState'
import { addLogs, entryFromFood } from './foodLog'
import { mergeDataset, previewMerge } from './importMerge'
import type { FoodItem, ImportedDataset } from './types'

const oats: FoodItem = {
  id: 'my-oats',
  name: 'Haferflocken',
  logCount: 3,
  lastLogged: '2026-11-03',
  per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7 },
  favorite: true,
}

/** Local: onboarding on Nov 1, own entries on Nov 2 and Nov 4, a weigh-in on Nov 3. */
function local() {
  let d = initFromOnboarding(
    createEmptyData(),
    { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'light', goalRatePctPerWeek: 0, date: '2026-11-01' },
    1,
  )
  d = { ...d, foods: [oats] }
  d = addLogs(d, [entryFromFood(oats, 100, '2026-11-02', '08:00', 'imp-0'), entryFromFood(oats, 50, '2026-11-04', '08:00', 'own-2')], 2)
  d = upsertDay(d, '2026-11-03', { scaleWeight: 79.5 }, 3)
  return { ...d, days: { ...d.days, '2026-11-04': { ...d.days['2026-11-04'], markedComplete: true } } }
}

/** Export: Oct 30 – Nov 3, entries on Nov 2 (replaces mine), daily totals only on Nov 3. */
const ds: ImportedDataset = {
  version: 1,
  meta: { sources: ['test'], cutoffDate: null, startDate: '2026-10-30', endDate: '2026-11-03', dayCount: 5, foodLogCount: 1, foodCount: 2 },
  days: [
    { ...emptyDay('2026-10-30'), scaleWeight: 81, mfExpenditure: 2600, mfTrendWeight: 81.2 },
    { ...emptyDay('2026-10-31'), scaleWeight: 80.8 },
    { ...emptyDay('2026-11-01'), scaleWeight: 80.6, steps: 9000 },
    { ...emptyDay('2026-11-02'), calories: 500, protein: 30, carbs: 50, fat: 10 },
    { ...emptyDay('2026-11-03'), calories: 2100, protein: 150, carbs: 200, fat: 70 },
  ],
  foodLogs: [
    {
      id: 'imp-0',
      date: '2026-11-02',
      time: '12:00',
      foodName: 'Skyr',
      servingSize: 'g',
      servingQty: 500,
      servingWeightG: 1,
      calories: 500,
      protein: 30,
      carbs: 50,
      fat: 10,
      micros: {},
    },
  ],
  foods: [
    {
      id: 'imp-food-0',
      name: 'haferflocken',
      logCount: 9,
      lastLogged: '2026-11-03',
      per100g: { calories: 370, protein: 13, carbs: 58, fat: 7 },
      portions: [{ label: 'cup', grams: 80 }],
    },
    { id: 'imp-food-1', name: 'Skyr', logCount: 4, lastLogged: '2026-11-02', per100g: { calories: 100, protein: 6, carbs: 10, fat: 2 } },
  ],
}

describe('file import: merge instead of replace', () => {
  it('previews what will happen', () => {
    expect(previewMerge(local(), ds)).toEqual({
      importedDays: 5,
      importedEntries: 1,
      newFoods: 1,
      overlapDays: 3,
      replacedEntries: 1,
      keptEntries: 1,
      range: ['2026-10-30', '2026-11-03'],
    })
  })

  it('merges days field by field, keeping your values and marks', () => {
    const m = mergeDataset(local(), ds, 9)
    expect(m.days['2026-11-01']).toMatchObject({ scaleWeight: 80.6, steps: 9000 }) // export wins where it has values
    expect(m.days['2026-11-03'].scaleWeight).toBe(79.5) // my weigh-in fills the gap
    expect(m.days['2026-11-03'].calories).toBe(2100) // daily total from the export
    expect(m.days['2026-11-04']).toMatchObject({ markedComplete: true, calories: 186 }) // outside the export: untouched
    expect(m.updatedAt).toBe(9)
  })

  it('replaces entries only on dates the export has entries for, with unique ids', () => {
    const m = mergeDataset(local(), ds, 9)
    expect(m.foodLogs.map((l) => [l.date, l.foodName]).sort()).toEqual([
      ['2026-11-02', 'Skyr'],
      ['2026-11-04', 'Haferflocken'],
    ])
    expect(new Set(m.foodLogs.map((l) => l.id)).size).toBe(2)
    expect(m.days['2026-11-02'].calories).toBe(500)
  })

  it('merges the catalog by name, keeping your food and adding new ones', () => {
    const m = mergeDataset(local(), ds, 9)
    const mine = m.foods.find((f) => f.id === 'my-oats')!
    expect(mine).toMatchObject({ favorite: true, logCount: 9, per100g: oats.per100g })
    expect(mine.portions).toEqual([{ label: 'cup', grams: 80 }])
    expect(m.foods.map((f) => f.name)).toEqual(['Haferflocken', 'Skyr'])
  })

  it('starts the model at the export’s first day when it reaches further back', () => {
    const m = mergeDataset(local(), ds, 9)
    expect(m).toMatchObject({ startDate: '2026-10-30', initialTdee: 2600, initialTrendWeight: 81.2, source: 'onboarding' })
    const later = mergeDataset(local(), { ...ds, meta: { ...ds.meta, startDate: '2026-11-02' }, days: ds.days.slice(3) }, 9)
    expect(later).toMatchObject({ startDate: '2026-11-01', initialTdee: local().initialTdee })
  })

  it('into an empty app it behaves like a fresh import', () => {
    const m = mergeDataset(createEmptyData(), ds, 9)
    expect(m).toMatchObject({ initialized: true, source: 'file-import', startDate: '2026-10-30' })
    expect(m.foodLogs).toHaveLength(1)
  })

  it('stores imported entry times as HH:MM or null (like a replacing import)', () => {
    const odd = [
      { ...ds.foodLogs[0], id: 'a', time: '8:05' },
      { ...ds.foodLogs[0], id: 'b', time: '25:00' },
    ]
    const m = mergeDataset(local(), { ...ds, foodLogs: odd }, 9)
    expect(m.foodLogs.filter((l) => l.date === '2026-11-02').map((l) => l.time)).toEqual(['08:05', null])
  })
})

describe('day totals from imported food entries', () => {
  it('days with entries but no totals get their totals (charts and expenditure read the totals)', async () => {
    const { fillMissingTotals } = await import('./foodLog')
    const { initFromDataset } = await import('./appState')
    const entry = { ...entryFromFood(oats, 200, '2026-11-05', '08:00', 'x1'), id: 'x1' }
    const only: ImportedDataset = {
      ...ds,
      days: [emptyDay('2026-11-05')],
      foodLogs: [entry],
      meta: { ...ds.meta, startDate: '2026-11-05', endDate: '2026-11-05' },
    }
    const data = fillMissingTotals(initFromDataset(createEmptyData(), only, 'file-import'))
    expect(data.days['2026-11-05'].calories).toBe(744)
    expect(fillMissingTotals(data)).toBe(data) // nothing left to fill
    const merged = mergeDataset(local(), only)
    expect(merged.days['2026-11-05'].calories).toBe(744)
  })
})

describe('catalog matching on import', () => {
  it('a food whose name differs only in case, accents or spaces is not new', () => {
    const d = { ...local(), foods: [oats, { ...oats, id: 'my-oats-2', name: 'Hafer Flocken' }] }
    const variants: FoodItem[] = [
      { ...oats, id: 'imp-1', name: '  haferflöcken' },
      { ...oats, id: 'imp-2', name: 'HAFER  FLOCKEN' },
    ]
    expect(previewMerge(d, { ...ds, foods: variants }).newFoods).toBe(0)
    expect(mergeDataset(d, { ...ds, foods: variants }).foods.map((f) => f.id)).toEqual(['my-oats', 'my-oats-2'])
  })
})
