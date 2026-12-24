import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import { describeCheckIn, explainCheckIn, lastMonth, lastWeekStart, monthRange, rangeReport, weekEndTarget, weeklyReport } from './coaching'
import { projectGoalDate } from './goalPlan'
import { computeCoachedTargets } from './coachedProgram'
import { addDays } from './dates'
import type { DayLog } from './types'

const kcal = (tdee: number, trendWeight: number, goalRate: number) =>
  computeCoachedTargets({ currentBaseTdee: tdee, currentTrendWeight: trendWeight, goalRatePctPerWeek: goalRate }).kcal

describe('check-in explanation', () => {
  it('splits the change into expenditure, weight and goal rate – parts add up', () => {
    const prev = { tdee: 2600, trendWeight: 82, goalRate: -0.5 }
    const next = { tdee: 2570, trendWeight: 81.4, goalRate: -0.75 }
    const e = explainCheckIn(
      { ...prev, kcal: kcal(prev.tdee, prev.trendWeight, prev.goalRate) },
      { ...next, kcal: kcal(next.tdee, next.trendWeight, next.goalRate) },
    )
    expect(e.expenditure).toBe(-30)
    expect(e.weight).toBe(3) // smaller body → smaller deficit
    expect(e.goalRate).toBe(-218)
    expect(e.expenditure! + e.weight! + e.goalRate!).toBe(e.total)
    expect(describeCheckIn(e)).toBe('Calorie target −245 kcal: expenditure −30 · weight change +3 · goal rate −218')
  })

  it('only shows the total when the previous basis is unknown', () => {
    const e = explainCheckIn({ kcal: 2400 }, { kcal: 2450, tdee: 2450, trendWeight: 80, goalRate: 0 })
    expect(e).toEqual({ total: 50, expenditure: null, weight: null, goalRate: null })
    expect(describeCheckIn(e)).toBe('Calorie target +50 kcal')
    expect(describeCheckIn(explainCheckIn(null, { kcal: 2450, tdee: 2450, trendWeight: 80, goalRate: 0 }))).toBe('Calorie target unchanged')
  })
})

describe('goal projection', () => {
  it('projects the date at the planned rate', () => {
    const p = projectGoalDate(80, -0.5, 76, '2026-11-06') // 0.4 kg/week → 10 weeks
    expect(p).toMatchObject({ status: 'on-track', date: '2027-01-15', kgPerWeek: -0.4 })
  })

  it('handles reached, no rate, wrong direction and no goal', () => {
    expect(projectGoalDate(76.02, -0.5, 76, '2026-11-06').status).toBe('reached')
    expect(projectGoalDate(80, 0, 76, '2026-11-06').status).toBe('no-rate')
    expect(projectGoalDate(80, 0.25, 76, '2026-11-06').status).toBe('wrong-direction')
    expect(projectGoalDate(80, -0.5, null, '2026-11-06').status).toBe('no-goal')
    expect(projectGoalDate(80, -0.1, 40, '2026-11-06').status).toBe('no-rate') // > 5 years
  })
})

describe('target at the end of a week', () => {
  const checkIns = [
    { date: '2026-10-20', after: { kcal: 2300 } },
    { date: '2026-10-27', after: { kcal: 2250 } },
    { date: '2026-11-03', after: { kcal: 2200 } },
  ]
  it('takes the latest check-in on or before the end, else the fallback', () => {
    expect(weekEndTarget(checkIns, '2026-11-01', 2100)).toBe(2250)
    expect(weekEndTarget(checkIns, '2026-11-03', 2100)).toBe(2200)
    expect(weekEndTarget(checkIns, '2026-10-19', 2100)).toBe(2100)
    expect(weekEndTarget(checkIns, '2026-10-19', null)).toBeNull()
    expect(weekEndTarget(checkIns, undefined, 2100)).toBe(2100)
    expect(weekEndTarget([], '2026-11-01', null)).toBeNull()
  })
  it('uses the stored order, not the dates', () => {
    expect(weekEndTarget([checkIns[1], checkIns[0]], '2026-11-01', null)).toBe(2300)
  })
})

describe('weekly report', () => {
  const grid: DayLog[] = Array.from({ length: 21 }, (_, i) => ({ ...emptyDay(addDays('2026-10-19', i)) }))
  const trend = grid.map((_, i) => 80 - i * 0.05)
  // week of 2026-10-26 (index 7..13): 5 logged days (one partial, it counts too), 2 weigh-ins
  grid[7] = { ...grid[7], calories: 2000, protein: 150, steps: 8000, scaleWeight: 79.8 }
  grid[8] = { ...grid[8], calories: 2200, protein: 170, steps: 600 }
  grid[9] = { ...grid[9], calories: 500, isPartial: true }
  grid[10] = { ...grid[10], calories: 2100, protein: 160, steps: 10000 }
  grid[12] = { ...grid[12], calories: 2300, protein: 140, scaleWeight: 79.5 }

  it('summarizes logged days, weigh-ins, averages and the trend change', () => {
    expect(lastWeekStart('2026-11-04')).toBe('2026-10-26')
    expect(weeklyReport(grid, trend, '2026-10-26', 2100)).toEqual({
      start: '2026-10-26',
      end: '2026-11-01',
      loggedDays: 5,
      avgKcal: 1820, // (2000 + 2200 + 500 + 2100 + 2300) / 5
      avgProtein: 124, // (150 + 170 + 0 + 160 + 140) / 5
      targetKcal: 2100,
      weighIns: 2,
      trendStart: 79.7,
      trendEnd: 79.35,
      trendChange: -0.35,
      avgSteps: 9000,
    })
  })

  it('works for the first week and returns null outside the data', () => {
    expect(weeklyReport(grid, trend, '2026-10-19')!.trendStart).toBeNull()
    expect(weeklyReport(grid, trend, '2027-01-04')).toBeNull()
    expect(weeklyReport([], [], '2026-10-19')).toBeNull()
  })
})

describe('month report', () => {
  it('names a calendar month and the last complete one', () => {
    expect(monthRange('2026-12-24')).toEqual({ start: '2026-12-01', end: '2026-12-31' })
    expect(monthRange('2026-02-10')).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    expect(monthRange('2024-02-10').end).toBe('2024-02-29') // leap year
    expect(lastMonth('2027-01-05')).toEqual({ start: '2026-12-01', end: '2026-12-31' })
  })

  it('sums a whole month the way the week does', () => {
    // The grid starts on 31 December, so the trend of the day before the month is in it.
    const grid: DayLog[] = Array.from({ length: 6 }, (_, i) => ({ ...emptyDay(addDays('2025-12-31', i)) }))
    const trend = [80.5, 80.4, 80.3, 80.2, 80.1, 80]
    grid[1] = { ...grid[1], calories: 2000, protein: 150, steps: 9000 }
    grid[2] = { ...grid[2], calories: 2200, protein: 160, scaleWeight: 80 }
    grid[3] = { ...grid[3], steps: 500 }
    grid[4] = { ...grid[4], calories: 1800, protein: 140 }
    const r = rangeReport(grid, trend, '2026-01-01', '2026-01-31')!
    expect(r).toMatchObject({ start: '2026-01-01', end: '2026-01-31', loggedDays: 3, avgKcal: 2000, avgProtein: 150, weighIns: 1 })
    expect(r.avgSteps).toBe(9000) // the 500-step day does not count as recorded
    expect(r.trendChange).toBe(-0.5) // 80.5 on 31 December, 80 on the month's last day in the grid
  })
})
