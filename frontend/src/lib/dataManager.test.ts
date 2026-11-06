import { describe, expect, it } from 'vitest'
import { createEmptyData, deriveSeries, initFromOnboarding, upsertDay, type AppData } from './appState'
import { hasValidCalories } from './cleaning'
import { clearNutrition, completionChoice, listNutritionDays, listWeighIns, nutritionStatus, setCompletion, setDayTotals, setWeighIn } from './dataManager'
import { addLogs, entryFromFood } from './foodLog'

const food = { id: 'f', name: 'Reis', logCount: 0, lastLogged: '2026-10-01', per100g: { calories: 350, protein: 7, carbs: 77, fat: 1 } }

function base(): AppData {
  return initFromOnboarding(
    createEmptyData(),
    {
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'moderate',
      goalRatePctPerWeek: 0,
      date: '2026-10-01',
    },
    1,
  )
}

describe('scale weight manager', () => {
  it('lists, edits and deletes weigh-ins (newest first)', () => {
    let d = setWeighIn(base(), '2026-10-03', 79.6, 18.5)
    d = setWeighIn(d, '2026-10-02', 79.9)
    expect(listWeighIns(d.days).map((w) => [w.date, w.kg, w.fatPercent])).toEqual([
      ['2026-10-03', 79.6, 18.5],
      ['2026-10-02', 79.9, null],
      ['2026-10-01', 80, null],
    ])
    d = setWeighIn(d, '2026-10-03', null)
    expect(listWeighIns(d.days)).toHaveLength(2)
    expect(d.days['2026-10-03'].fatPercent).toBeNull()
  })

  it('a corrected weigh-in changes the trend', () => {
    let d = setWeighIn(base(), '2026-10-05', 95) // typo
    const wrong = deriveSeries(d, '2026-10-05').trendWeight.at(-1)!
    d = setWeighIn(d, '2026-10-05', 79.5)
    expect(deriveSeries(d, '2026-10-05').trendWeight.at(-1)!).toBeLessThan(wrong)
  })
})

describe('nutrition manager', () => {
  it('lists days with status and entry count', () => {
    let d = addLogs(base(), [entryFromFood(food, 600, '2026-10-02', '12:00', 'a')]) // 2100 kcal
    d = addLogs(d, [entryFromFood(food, 100, '2026-10-03', '12:00', 'b')]) // 350 kcal → partial
    const rows = listNutritionDays(d)
    expect(rows.map((r) => [r.date, r.calories, r.entries, r.status, r.counted])).toEqual([
      ['2026-10-03', 350, 1, 'partial', false],
      ['2026-10-02', 2100, 1, 'counted', true],
    ])
  })

  it('complete / incomplete overrides decide what feeds the expenditure model', () => {
    let d = addLogs(base(), [entryFromFood(food, 100, '2026-10-03', '12:00', 'b')])
    d = setCompletion(d, '2026-10-03', 'complete')
    expect(nutritionStatus(d.days['2026-10-03'])).toBe('forcedComplete')
    expect(hasValidCalories(d.days['2026-10-03'])).toBe(true)
    d = setCompletion(d, '2026-10-03', 'incomplete')
    expect(nutritionStatus(d.days['2026-10-03'])).toBe('excluded')
    expect(hasValidCalories(d.days['2026-10-03'])).toBe(false)
    expect(completionChoice(d.days['2026-10-03'])).toBe('incomplete')
    d = setCompletion(d, '2026-10-03', 'auto')
    expect(completionChoice(d.days['2026-10-03'])).toBe('auto')
    // Overrides survive later log edits (totals are recomputed, flags kept).
    d = setCompletion(d, '2026-10-03', 'incomplete')
    d = addLogs(d, [entryFromFood(food, 500, '2026-10-03', '19:00', 'c')])
    expect(d.days['2026-10-03'].markedIncomplete).toBe(true)
  })

  it('edits totals only on days without entries', () => {
    let d = upsertDay(base(), '2026-10-04', { calories: 2000, protein: 150, fat: 60, carbs: 200, isPartial: false })
    d = setDayTotals(d, '2026-10-04', { calories: 2300, protein: 160, fat: 70, carbs: 230 })
    expect(d.days['2026-10-04']).toMatchObject({ calories: 2300, protein: 160 })
    d = setDayTotals(d, '2026-10-04', { calories: 500, protein: 30, fat: 10, carbs: 60 })
    expect(d.days['2026-10-04'].isPartial).toBe(true)
    const withLogs = addLogs(d, [entryFromFood(food, 100, '2026-10-05', '12:00', 'x')])
    expect(() => setDayTotals(withLogs, '2026-10-05', { calories: 1, protein: 0, fat: 0, carbs: 0 })).toThrow(/food log/)
  })

  it('clearNutrition removes entries and totals but keeps the weigh-in', () => {
    let d = addLogs(base(), [entryFromFood(food, 600, '2026-10-01', '12:00', 'a')])
    d = setCompletion(d, '2026-10-01', 'complete')
    d = clearNutrition(d, '2026-10-01')
    expect(d.foodLogs).toHaveLength(0)
    expect(d.days['2026-10-01']).toMatchObject({ calories: null, scaleWeight: 80, markedComplete: false })
    expect(listNutritionDays(d)).toEqual([])
  })
})
