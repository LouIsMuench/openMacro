import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import {
  avgOf,
  balanceSummary,
  bodyComposition,
  changeOver,
  countThisWeek,
  daysUntilCheckIn,
  energyBalance,
  expenditureBand,
  goalProgress,
  habitDays,
  rangeSummary,
  weekOf,
  weightInsights,
} from './insights'

describe('series helpers', () => {
  it('changeOver uses the nearest earlier value', () => {
    expect(changeOver([90, 89, 88, 87], 3)).toBe(-3)
    expect(changeOver([90, null, 88, null], 2)).toBe(-2) // latest = 88 @2, start @0
    expect(changeOver([90], 3)).toBeNull()
  })

  it('rangeSummary', () => {
    expect(rangeSummary([2600, null, 2580, 2560])).toEqual({ average: 2580, difference: -40 })
    expect(rangeSummary([null])).toBeNull()
  })

  it('weekOf is Monday-based', () => {
    expect(weekOf('2026-11-04')).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'])
    expect(weekOf('2026-11-08')[0]).toBe('2026-11-02') // Sunday belongs to the same week
  })
})

describe('expenditure band', () => {
  it('narrows with consistent raw estimates and widens while holding', () => {
    const n = 20
    const base = Array(n).fill(2500)
    const raw = Array.from({ length: n }, (_, i) => (i < 15 ? 2500 + (i % 2 ? 40 : -40) : null))
    const updated = raw.map((r) => r != null)
    const band = expenditureBand(base, raw, updated)
    const w = (i: number) => band[i].hi - band[i].lo
    expect(w(14)).toBeLessThan(2 * 25) // sd ≈ 41 / √14 ≈ 11 → clamped to 15
    expect(w(14)).toBe(30)
    expect(w(19)).toBe(30 + 2 * 1.5 * 5) // 5 holding days × 1.5 kcal per side
  })
})

describe('weight & energy insights', () => {
  it('weekly change, implied balance and 30-day projection', () => {
    const trend = Array.from({ length: 30 }, (_, i) => 90 - 0.05 * i) // −0.35 kg/week
    const w = weightInsights(trend)!
    expect(w.weeklyChange).toBeCloseTo(-0.35, 6)
    expect(w.dailyEnergyBalance).toBeCloseTo(-375, 6) // −0.05 kg/day × 7500
    expect(w.projection30).toBeCloseTo(88.55 - 1.5, 6)
  })

  it('energy balance per day', () => {
    const grid = [{ ...emptyDay('2026-11-01'), calories: 2000 }, emptyDay('2026-11-02')]
    expect(energyBalance(grid, [2500, 2490], 7)).toEqual([
      { date: '2026-11-01', intake: 2000, expenditure: 2500, balance: -500 },
      { date: '2026-11-02', intake: null, expenditure: 2490, balance: null },
    ])
  })

  it('balance summary averages logged days only (vs. expenditure or target)', () => {
    const days = [
      { date: 'a', intake: 1500, expenditure: 2600, balance: -1100 },
      { date: 'b', intake: null, expenditure: 9999, balance: null },
      { date: 'c', intake: 1700, expenditure: 2640, balance: -940 },
    ]
    expect(balanceSummary(days)).toEqual({ intake: 1600, reference: 2620, difference: -1020 })
    expect(balanceSummary(days, 1514)).toEqual({ intake: 1600, reference: 1514, difference: 86 })
    expect(balanceSummary([{ date: 'x', intake: null, expenditure: 2000, balance: null }])).toBeNull()
  })

  it('habits & goal progress & check-in countdown', () => {
    const days = { '2026-11-02': { ...emptyDay('2026-11-02'), scaleWeight: 80 }, '2026-11-04': { ...emptyDay('2026-11-04'), scaleWeight: 79.8 } }
    expect(countThisWeek(days, '2026-11-04', (d) => d.scaleWeight != null)).toBe(2)
    expect(habitDays([emptyDay('a'), { ...emptyDay('b'), scaleWeight: 1 }], (d) => d.scaleWeight != null, 4)).toEqual([false, false, false, true])
    expect(goalProgress(93.5, 80, 87.2)).toBeCloseTo(0.4667, 3)
    expect(goalProgress(93.5, null, 87.2)).toBeNull()
    expect(daysUntilCheckIn('2026-11-02', '2026-11-04')).toBe(5)
    expect(daysUntilCheckIn(null, '2026-11-04')).toBe(0)
    // Check-in weekday (2026-11-02 is a Monday): steady rhythm 7 days, a late check-in keeps the weekday
    expect(daysUntilCheckIn('2026-11-02', '2026-11-04', 0)).toBe(5)
    expect(daysUntilCheckIn('2026-11-05', '2026-11-05', 0)).toBe(4) // Thursday → Monday
    expect(daysUntilCheckIn('2026-11-07', '2026-11-07', 0)).toBe(9) // Saturday → not two days later, the Monday after
    expect(daysUntilCheckIn('2026-11-02', '2026-11-20', 0)).toBe(0) // overdue
  })
})

describe('averages and body composition', () => {
  it('avgOf ignores nulls and is unrounded', () => {
    expect(avgOf([1, null, 2])).toBe(1.5)
    expect(avgOf([null, null])).toBeNull()
    expect(avgOf([])).toBeNull()
  })

  it('bodyComposition sorts measurements and derives fat and lean mass', () => {
    const rows = bodyComposition({
      '2026-11-03': { ...emptyDay('2026-11-03'), scaleWeight: 80, fatPercent: 20 },
      '2026-11-01': { ...emptyDay('2026-11-01'), scaleWeight: null, fatPercent: 21.5 },
      '2026-11-02': { ...emptyDay('2026-11-02'), scaleWeight: 81 },
    })
    expect(rows).toEqual([
      { date: '2026-11-01', pct: 21.5, weight: null, fatMass: null, leanMass: null },
      { date: '2026-11-03', pct: 20, weight: 80, fatMass: 16, leanMass: 64 },
    ])
  })
})

describe('holdingStatus', () => {
  it('explains the weekly holding rule', async () => {
    const { holdingStatus } = await import('./insights')
    const { DEFAULT_EXPENDITURE_PARAMS: P } = await import('./expenditure')
    const grid = Array.from({ length: 20 }, (_, i) => ({
      ...emptyDay(`2026-10-${String(i + 1).padStart(2, '0')}`),
      calories: i % 2 ? 2200 : null,
      scaleWeight: i === 18 ? 80 : null,
    }))
    const s = holdingStatus(grid, P)
    expect(s).toMatchObject({ nutritionDays: 4, weighIns: 1, loggedLong: 7, canUpdate: true }) // days 13,15,17,19
    expect(holdingStatus(grid.slice(0, 15), P)).toMatchObject({ weighIns: 0, canUpdate: false })
    // The engine's own `updated` series wins (last flag); the counts stay the same.
    expect(holdingStatus(grid, P, [true, false])).toEqual({ ...s, canUpdate: false })
    expect(holdingStatus(grid.slice(0, 15), P, [false, true]).canUpdate).toBe(true)
    expect(holdingStatus(grid, P, undefined)).toEqual(s)
    // No days in the series: not holding, as the expenditure screen shows it today.
    expect(holdingStatus([], P, []).canUpdate).toBe(true)
    expect(holdingStatus([], P).canUpdate).toBe(false)
  })
})
