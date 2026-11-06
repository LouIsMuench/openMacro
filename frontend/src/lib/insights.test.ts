import { describe, expect, it } from 'vitest'
import { createEmptyData, emptyDay, initFromOnboarding, upsertDay } from './appState'
import { startGoal } from './checkIn'
import {
  balanceSummary,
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
  })
})

describe('goal phases', () => {
  it('startGoal closes the open phase at the current trend and opens a new one', () => {
    let d = initFromOnboarding(
      createEmptyData(),
      {
        sex: 'male',
        ageYears: 30,
        heightCm: 180,
        weightKg: 90,
        activity: 'moderate',
        goalRatePctPerWeek: 0,
        date: '2026-10-01',
      },
      1,
    )
    d = upsertDay(d, '2026-10-10', { scaleWeight: 89 })
    const g = startGoal(d, { rate: -0.75, goalWeight: 82 }, '2026-10-10', 5)
    expect(g.goals).toHaveLength(2)
    expect(g.goals[0]).toMatchObject({ start: '2026-10-01', end: '2026-10-10', startWeight: 90 })
    expect(g.goals[0].endWeight).toBeCloseTo(g.goals[1].startWeight, 6)
    expect(g.goals[1]).toMatchObject({ start: '2026-10-10', end: null, rate: -0.75, goalWeight: 82 })
    expect(g.settings.goalRatePctPerWeek).toBe(-0.75)
  })
})

describe('editCurrentGoal', () => {
  it('updates the open phase only', async () => {
    const { editCurrentGoal } = await import('./checkIn')
    let d = initFromOnboarding(
      createEmptyData(),
      {
        sex: 'female',
        ageYears: 30,
        heightCm: 165,
        weightKg: 70,
        activity: 'light',
        goalRatePctPerWeek: -0.5,
        date: '2026-10-01',
      },
      1,
    )
    d = startGoal(d, { rate: -0.5, goalWeight: 65 }, '2026-10-08')
    const e = editCurrentGoal(d, { goalWeight: 63, rate: -0.75 })
    expect(e.goals[0].goalWeight).toBeNull()
    expect(e.goals[1]).toMatchObject({ goalWeight: 63, rate: -0.75 })
    expect(e.settings.goalRatePctPerWeek).toBe(-0.75)
  })
})

describe('holdingStatus', () => {
  it('explains the weekly TrackerApp-style rule', async () => {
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
  })
})
