import { addDays, dateRange, daysBetween, weekdayIndex } from './dates'
import { entryNutrient } from './nutrients'
import type { FoodLogEntry, ISODate } from './types'

/** Pure helpers for the metric detail screens (goal progress, habits, contributors, macro split). */

// ---------------------------------------------------------------- goal progress (waterfall)

export interface WaterfallStep {
  /** Week number since the goal started (1, 2, …). */
  week: number
  /** Distance to the goal weight before and after this week (kg, ≥ 0). */
  from: number
  to: number
  /** Towards the goal (distance shrank) or away from it. */
  kind: 'towards' | 'away'
}

export interface Waterfall {
  /** Distance to the goal at the start (week 0). */
  start: number
  steps: WaterfallStep[]
  /** Distance now. */
  current: number
}

/**
 * Distance to the goal weight week by week since the goal started: the first bar is the distance at the start,
 * each week adds a floating bar for how much closer (towards) or further (away) it got, the last bar is the
 * distance now. A week uses its last known value (scale or trend weight); weeks without one change nothing.
 */
export function goalWaterfall(dates: ISODate[], values: (number | null)[], goalStart: ISODate, goalWeight: number): Waterfall | null {
  const weekly: (number | null)[] = []
  let first: number | null = null
  dates.forEach((d, i) => {
    if (d < goalStart) {
      if (values[i] != null) first = values[i] // last value before the start counts as the start weight
      return
    }
    const w = Math.floor(daysBetween(goalStart, d) / 7)
    while (weekly.length <= w) weekly.push(null)
    if (values[i] != null) {
      weekly[w] = values[i]
      if (w === 0 && first == null) first = values[i]
    }
  })
  if (first == null) first = weekly.find((v) => v != null) ?? null
  if (first == null) return null
  const start = Math.abs(first - goalWeight)
  let prev = start
  const steps: WaterfallStep[] = []
  // Week 0 is the starting point; its own movement shows from week 1 on.
  weekly.forEach((v, k) => {
    if (v == null) return
    const dist = Math.abs(v - goalWeight)
    if (k === 0) {
      prev = dist
      return
    }
    steps.push({ week: k, from: prev, to: dist, kind: dist <= prev ? 'towards' : 'away' })
    prev = dist
  })
  return { start, steps, current: prev }
}

// ---------------------------------------------------------------- habits

/** Consecutive tracked days ending today (or yesterday, while today is still open). */
export function currentStreak(tracked: (d: ISODate) => boolean, today: ISODate): number {
  let d = tracked(today) ? today : addDays(today, -1)
  let n = 0
  while (tracked(d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}

export interface CalendarCell {
  date: ISODate
  /** Belongs to a neighbouring month (shown dimmed). */
  outside: boolean
}

/** Month calendar (Monday first): full weeks covering the month, including neighbouring days. */
export function monthGrid(year: number, month: number): CalendarCell[][] {
  const first = `${year}-${String(month).padStart(2, '0')}-01` as ISODate
  const last = addDays(month === 12 ? (`${year + 1}-01-01` as ISODate) : (`${year}-${String(month + 1).padStart(2, '0')}-01` as ISODate), -1)
  const start = addDays(first, -weekdayIndex(first))
  const end = addDays(last, 6 - weekdayIndex(last))
  const days = dateRange(start, end)
  const weeks: CalendarCell[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7).map((date) => ({ date, outside: date < first || date > last })))
  return weeks
}

/** Year heatmap: week columns (Monday first) of 7 cells; days outside the year are null. */
export function yearGrid(year: number): (ISODate | null)[][] {
  const jan1 = `${year}-01-01` as ISODate
  const dec31 = `${year}-12-31` as ISODate
  const days = dateRange(addDays(jan1, -weekdayIndex(jan1)), dec31)
  const cols: (ISODate | null)[][] = []
  for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7).map((d) => (d < jan1 || d > dec31 ? null : d)))
  return cols
}

// ---------------------------------------------------------------- nutrition

export interface Contributor {
  name: string
  amount: number
  /** Share of the day's total (0..1). */
  share: number
}

/** Foods that contributed most of a nutrient on a day (same food logged twice counts together). */
export function topContributors(logs: FoodLogEntry[], key: string, n = 3): Contributor[] {
  const by = new Map<string, number>()
  for (const e of logs) {
    const v = key === 'protein' || key === 'fat' || key === 'carbs' || key === 'calories' ? e[key] : entryNutrient(e, key)
    if (v != null && v > 0) by.set(e.foodName, (by.get(e.foodName) ?? 0) + v)
  }
  const total = [...by.values()].reduce((a, b) => a + b, 0)
  if (!total) return []
  return [...by]
    .map(([name, amount]) => ({ name, amount: Math.round(amount * 10) / 10, share: amount / total }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n)
}

/** Amount as whole percent of its target value (e.g. 45 g of 60 g → 75). */
export const pctOfTarget = (amount: number, target: number) => Math.round((amount / target) * 100)

/** Share of each part of `macroKcal` in its total (percent, unrounded; an empty day divides by 1). */
export function macroKcalShares(m: ReturnType<typeof macroKcal>) {
  const total = m.protein + m.fat + m.carbs + m.other || 1
  return { protein: (m.protein / total) * 100, fat: (m.fat / total) * 100, carbs: (m.carbs / total) * 100, other: (m.other / total) * 100 }
}

/** The macro that brings the most calories (ties: protein, then carbs, then fat). */
export function dominantMacro(d: { protein: number | null; fat: number | null; carbs: number | null }): 'protein' | 'carbs' | 'fat' {
  const { protein: p, carbs: c, fat: f } = macroKcal({ ...d, calories: null })
  return p >= c && p >= f ? 'protein' : c >= f ? 'carbs' : 'fat'
}

/** Calories from protein, fat and carbs, plus the rest (alcohol, rounding) — for stacked macro bars. */
export function macroKcal(d: { calories: number | null; protein: number | null; fat: number | null; carbs: number | null }) {
  const protein = 4 * (d.protein ?? 0),
    fat = 9 * (d.fat ?? 0),
    carbs = 4 * (d.carbs ?? 0)
  const other = Math.max(0, (d.calories ?? 0) - protein - fat - carbs)
  return { protein, fat, carbs, other }
}
