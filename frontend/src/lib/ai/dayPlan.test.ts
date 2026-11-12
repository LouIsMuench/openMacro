import { describe, expect, it } from 'vitest'
import { planDay } from './dayPlan'

const rest = (kcal: number) => ({ kcal, protein: 100, fat: 40, carbs: 200 })
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('planDay', () => {
  it('early in the day: four meals that add up to the rest', () => {
    const p = planDay(rest(1800), 7)
    expect(p.kind).toBe('plan')
    expect(p.meals.map((m) => [m.slot, m.hour])).toEqual([
      ['breakfast', 8],
      ['lunch', 12],
      ['snack', 15],
      ['dinner', 19],
    ])
    expect(sum(p.meals.map((m) => m.kcal))).toBe(1800)
    expect(p.meals[1].kcal).toBeGreaterThan(p.meals[2].kcal)
  })
  it('only meals that are still ahead', () => {
    expect(planDay(rest(1200), 13).meals.map((m) => m.slot)).toEqual(['snack', 'dinner'])
    expect(planDay(rest(1200), 12).meals.map((m) => m.slot)).toEqual(['lunch', 'snack', 'dinner'])
  })
  it('after the last meal slot: one evening meal in the next hour (at most 23)', () => {
    expect(planDay(rest(700), 20).meals).toMatchObject([{ slot: 'evening', hour: 21, kcal: 700 }])
    expect(planDay(rest(700), 23).meals[0].hour).toBe(23)
  })
  it('less rest → fewer meals, the smallest dropped first, order kept', () => {
    // 500 kcal: room for two meals of at least 250 → lunch and dinner
    expect(planDay(rest(500), 7).meals.map((m) => m.slot)).toEqual(['lunch', 'dinner'])
    // 420 kcal: one meal → the largest weight (dinner)
    expect(planDay(rest(420), 7).meals.map((m) => m.slot)).toEqual(['dinner'])
  })
  it('below 400 kcal: one small thing, no plan', () => {
    const p = planDay(rest(250), 14)
    expect(p.kind).toBe('small')
    expect(p.meals).toMatchObject([{ slot: 'snack', hour: 15, kcal: 250 }])
  })
  it('nothing left: no meals', () => {
    expect(planDay(rest(0), 10)).toEqual({ kind: 'small', meals: [] })
    expect(planDay(rest(-300), 10)).toEqual({ kind: 'small', meals: [] })
  })
  it('macros are split by the kcal share; negative macros count as 0', () => {
    const p = planDay({ kcal: 1000, protein: 90, fat: -5, carbs: 200 }, 12)
    expect(sum(p.meals.map((m) => m.protein))).toBeGreaterThanOrEqual(88)
    expect(sum(p.meals.map((m) => m.protein))).toBeLessThanOrEqual(92)
    expect(p.meals.every((m) => m.fat === 0)).toBe(true)
    expect(sum(p.meals.map((m) => m.kcal))).toBe(1000)
  })
})
