import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import { planNutritionWrite } from './healthWrite'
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

  it('only looks at the last 30 days', () => {
    const plan = planNutritionWrite({ '2026-10-01': day('2026-10-01', 2000), '2026-10-08': day('2026-10-08', 2000) }, {}, '2026-11-06')
    expect(plan.write.map((w) => w.date)).toEqual(['2026-10-08'])
  })
})
