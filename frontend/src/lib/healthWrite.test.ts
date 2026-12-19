import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import { nutritionTotals, planNutritionWrite } from './healthWrite'
import type { DayLog } from './types'

const day = (date: string, calories: number | null, extra: Partial<DayLog> = {}): DayLog => ({
  ...emptyDay(date),
  calories,
  protein: 150,
  fat: 70,
  carbs: 200,
  ...extra,
})

describe('nutrition write plan', () => {
  it('writes new days, skips unchanged ones, rewrites changed ones', () => {
    const days = { '2026-11-05': day('2026-11-05', 2100), '2026-11-06': day('2026-11-06', 1800) }
    const first = planNutritionWrite(days, {}, '2026-11-06')
    expect(first.write.map((w) => w.date)).toEqual(['2026-11-05', '2026-11-06'])
    expect(first.write[0]).toMatchObject({ kcal: 2100, protein: 150, fat: 70, carbs: 200 })
    expect(first.remove).toEqual([])

    expect(planNutritionWrite(days, first.memo, '2026-11-06').write).toEqual([])

    const changed = { ...days, '2026-11-06': day('2026-11-06', 2000) }
    expect(planNutritionWrite(changed, first.memo, '2026-11-06').write.map((w) => w.date)).toEqual(['2026-11-06'])
  })

  it('deletes days that were written and are empty now; ignores days that were never written', () => {
    const memo = planNutritionWrite({ '2026-11-05': day('2026-11-05', 2100) }, {}, '2026-11-06').memo
    const plan = planNutritionWrite({ '2026-11-05': day('2026-11-05', null), '2026-11-04': day('2026-11-04', 0) }, memo, '2026-11-06')
    expect(plan.remove).toEqual(['2026-11-05'])
    expect(plan.write).toEqual([])
    expect(plan.memo).toEqual({})
  })

  it('never writes back a day whose energy came from the health store', () => {
    const imported = day('2026-11-05', 2100, { sources: { calories: 'health' } })
    expect(nutritionTotals(imported)).toBeNull()
    const plan = planNutritionWrite({ '2026-11-05': imported }, {}, '2026-11-06')
    expect(plan.write).toEqual([])
    // A day imported earlier and written before is taken out again, so no copy of it is left there.
    const memo = planNutritionWrite({ '2026-11-05': day('2026-11-05', 2100) }, {}, '2026-11-06').memo
    expect(planNutritionWrite({ '2026-11-05': imported }, memo, '2026-11-06').remove).toEqual(['2026-11-05'])
  })

  it('only looks at the last 30 days', () => {
    const plan = planNutritionWrite({ '2026-10-01': day('2026-10-01', 2000), '2026-10-08': day('2026-10-08', 2000) }, {}, '2026-11-06')
    expect(plan.write.map((w) => w.date)).toEqual(['2026-10-08'])
  })
})

describe('nutritionTotals', () => {
  it('a day with calories gives its totals, missing macros count as 0', () => {
    expect(nutritionTotals(day('2026-11-05', 2100))).toEqual({ kcal: 2100, protein: 150, fat: 70, carbs: 200 })
    expect(nutritionTotals(day('2026-11-05', 450, { protein: null, fat: null, carbs: null }))).toEqual({ kcal: 450, protein: 0, fat: 0, carbs: 0 })
  })

  it('no day, no calories, 0 or negative calories: nothing to write', () => {
    expect(nutritionTotals(undefined)).toBeNull()
    expect(nutritionTotals(day('2026-11-05', null))).toBeNull()
    expect(nutritionTotals(day('2026-11-05', 0))).toBeNull()
    expect(nutritionTotals(day('2026-11-05', -5))).toBeNull()
  })
})
