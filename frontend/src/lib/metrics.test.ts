import { describe, expect, it } from 'vitest'
import { dateRange } from './dates'
import { currentStreak, dominantMacro, goalWaterfall, macroKcal, macroKcalShares, monthGrid, pctOfTarget, topContributors, yearGrid } from './metrics'
import type { FoodLogEntry } from './types'

describe('goal waterfall', () => {
  it('shows the start distance, each week towards / away, and the distance now', () => {
    const dates = dateRange('2026-07-23', '2026-08-12') // 3 weeks
    const v: (number | null)[] = dates.map(() => null)
    v[0] = 100 // start: 10 kg from 90
    v[6] = 98 // end of week 0
    v[10] = 97 // week 1
    v[16] = 97.6 // week 2: gained
    const w = goalWaterfall(dates, v, '2026-07-23', 90)!
    expect(w.start).toBe(10)
    expect(w.steps.map((s) => [s.week, Math.round(s.from * 10) / 10, Math.round(s.to * 10) / 10, s.kind])).toEqual([
      [1, 8, 7, 'towards'],
      [2, 7, 7.6, 'away'],
    ])
    expect(Math.round(w.current * 10) / 10).toBe(7.6)
  })

  it('needs at least one value', () => {
    expect(goalWaterfall(['2026-07-23'], [null], '2026-07-23', 80)).toBeNull()
  })
})

describe('habits', () => {
  it('counts the streak up to today, or up to yesterday while today is open', () => {
    const tracked = new Set(['2026-11-04', '2026-11-05', '2026-11-06'])
    expect(currentStreak((d) => tracked.has(d), '2026-11-06')).toBe(3)
    expect(currentStreak((d) => tracked.has(d), '2026-11-07')).toBe(3)
    expect(currentStreak((d) => tracked.has(d), '2026-11-09')).toBe(0)
  })

  it('builds Monday-first month and year grids', () => {
    const nov = monthGrid(2026, 11)
    expect(nov[0][0]).toEqual({ date: '2026-10-26', outside: true })
    expect(nov[0][6]).toEqual({ date: '2026-11-01', outside: false })
    expect(nov.at(-1)!.at(-1)).toEqual({ date: '2026-12-06', outside: true })
    const y = yearGrid(2026)
    expect(y[0][0]).toBeNull() // Dec 29, 2025
    expect(y[0][3]).toBe('2026-01-01') // a Thursday
    expect(y.flat().filter(Boolean)).toHaveLength(365)
  })
})

describe('nutrition', () => {
  const e = (foodName: string, protein: number, fiber?: number) => ({ foodName, protein, fiber, calories: 100 }) as unknown as FoodLogEntry
  it('ranks the top contributors of a nutrient', () => {
    const top = topContributors([e('Quark', 60), e('Chicken', 40), e('Quark', 20), e('Bread', 10, 4)], 'protein', 2)
    expect(top.map((c) => [c.name, c.amount, Math.round(c.share * 100)])).toEqual([
      ['Quark', 80, 62],
      ['Chicken', 40, 31],
    ])
    expect(topContributors([e('Bread', 10, 4)], 'fiber')).toEqual([{ name: 'Bread', amount: 4, share: 1 }])
  })

  it('splits calories into macros and the rest', () => {
    expect(macroKcal({ calories: 2000, protein: 150, fat: 60, carbs: 200 })).toEqual({ protein: 600, fat: 540, carbs: 800, other: 60 })
  })

  it('names the macro with the most calories (ties: protein, then carbs)', () => {
    expect(dominantMacro({ protein: 30, fat: 5, carbs: 10 })).toBe('protein')
    expect(dominantMacro({ protein: 5, fat: 5, carbs: 50 })).toBe('carbs')
    expect(dominantMacro({ protein: 5, fat: 20, carbs: 10 })).toBe('fat') // 180 kcal fat > 40 carbs
    expect(dominantMacro({ protein: 9, fat: 4, carbs: 9 })).toBe('protein') // 36 = 36 = 36
    expect(dominantMacro({ protein: 1, fat: 4, carbs: 9 })).toBe('carbs') // 36 = 36
    expect(dominantMacro({ protein: null, fat: null, carbs: null })).toBe('protein')
  })
})

describe('percent of target and macro shares', () => {
  it('rounds the share of a target to whole percent', () => {
    expect(pctOfTarget(45, 60)).toBe(75)
    expect(pctOfTarget(1, 3)).toBe(33)
    expect(pctOfTarget(2.5, 100)).toBe(3)
  })
  it('splits macro calories into shares of their total; an empty day is all zero', () => {
    const s = macroKcalShares(macroKcal({ calories: 1000, protein: 50, fat: 20, carbs: 150 }))
    expect(s).toEqual({ protein: 20, fat: 18, carbs: 60, other: 2 })
    expect(macroKcalShares({ protein: 0, fat: 0, carbs: 0, other: 0 })).toEqual({ protein: 0, fat: 0, carbs: 0, other: 0 })
  })
})
