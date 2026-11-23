import { hasValidCalories } from './cleaning'
import { KCAL_PER_KG } from './coachedProgram'
import { addDays, daysBetween, weekdayIndex } from './dates'
import type { ExpenditureParams } from './expenditure'
import type { DayLog, ISODate } from './types'

/** Pure helpers behind the dashboard cards and the Expenditure / Weight Trend detail screens. */

export const CHANGE_WINDOWS = [3, 7, 14, 30, 90] as const

const lastIndexWithValue = (v: (number | null)[], upTo = v.length - 1) => {
  for (let i = Math.min(upTo, v.length - 1); i >= 0; i--) if (v[i] != null) return i
  return -1
}

/** Change of a series over the last `days` days (latest value − value `days` earlier). */
export function changeOver(values: (number | null)[], days: number): number | null {
  const end = lastIndexWithValue(values)
  if (end < 0) return null
  const startIdx = end - days
  if (startIdx < 0) return null
  const start = lastIndexWithValue(values, startIdx)
  if (start < 0) return null
  return values[end]! - values[start]!
}

/** Mean of the non-null values (unrounded); null when there are none. */
export const avgOf = (v: (number | null)[]): number | null => {
  const x = v.filter((n): n is number => n != null)
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null
}

/** Mean and first→last difference of the non-null values in `values`. */
export function rangeSummary(values: (number | null)[]): { average: number; difference: number } | null {
  const v = values.filter((x): x is number => x != null)
  if (!v.length) return null
  return { average: v.reduce((a, b) => a + b, 0) / v.length, difference: v[v.length - 1] - v[0] }
}

/** Monday-based week (7 ISO dates) containing `date`. */
export function weekOf(date: ISODate): ISODate[] {
  const monday = addDays(date, -weekdayIndex(date))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export interface Band {
  lo: number
  hi: number
}

/**
 * Uncertainty band around expenditure (own heuristic, shown as "Schwankungsbereich"):
 * half-width = standard error of the raw window estimates of the last 14 update days,
 * clamped to [15, 200] kcal; while holding, the band widens by 1.5 kcal/day (max 120).
 */
export function expenditureBand(base: number[], raw: (number | null)[], updated: boolean[], lookback = 14): Band[] {
  let half = 150
  return base.map((b, t) => {
    if (updated[t]) {
      const recent: number[] = []
      for (let i = t; i >= 0 && recent.length < lookback; i--) if (raw[i] != null) recent.push(raw[i]!)
      if (recent.length >= 3) {
        const mean = recent.reduce((a, c) => a + c, 0) / recent.length
        const sd = Math.sqrt(recent.reduce((a, c) => a + (c - mean) ** 2, 0) / (recent.length - 1))
        half = Math.min(200, Math.max(15, sd / Math.sqrt(recent.length)))
      }
    } else {
      half = Math.min(120, half + 1.5)
    }
    return { lo: Math.round(b - half), hi: Math.round(b + half) }
  })
}

export interface WeightInsights {
  current: number
  /** Trend change per week over the past three weeks (kg). */
  weeklyChange: number
  /** Implied daily energy balance from that rate (kcal/day, negative = deficit). */
  dailyEnergyBalance: number
  /** Trend weight in 30 days at the current rate. */
  projection30: number
}

export function weightInsights(trend: (number | null)[]): WeightInsights | null {
  const end = lastIndexWithValue(trend)
  if (end < 0) return null
  const current = trend[end]!
  const change21 = changeOver(trend, 21) ?? changeOver(trend, Math.max(1, end)) ?? 0
  const days = changeOver(trend, 21) != null ? 21 : Math.max(1, end)
  const perDay = change21 / days
  return {
    current,
    weeklyChange: perDay * 7,
    dailyEnergyBalance: perDay * KCAL_PER_KG,
    projection30: current + perDay * 30,
  }
}

export interface BalanceDay {
  date: ISODate
  intake: number | null
  expenditure: number
  balance: number | null
}

/** Intake − expenditure for the last `days` days of the grid. */
export function energyBalance(grid: DayLog[], baseTdee: number[], days = 7): BalanceDay[] {
  const start = Math.max(0, grid.length - days)
  return grid.slice(start).map((d, i) => {
    const expenditure = baseTdee[start + i]
    const intake = hasValidCalories(d) ? d.calories : null
    return { date: d.date, intake, expenditure, balance: intake == null ? null : intake - expenditure }
  })
}

/**
 * Averages over the logged days of a balance window: intake − reference (expenditure, or the calorie target
 * when `reference` is given) = difference. Days without valid intake are ignored on both sides.
 */
export function balanceSummary(days: BalanceDay[], reference?: number): { intake: number; reference: number; difference: number } | null {
  const logged = days.filter((d) => d.intake != null)
  if (!logged.length) return null
  const intake = Math.round(logged.reduce((a, d) => a + d.intake!, 0) / logged.length)
  const ref = Math.round(reference ?? logged.reduce((a, d) => a + d.expenditure, 0) / logged.length)
  return { intake, reference: ref, difference: intake - ref }
}

/** Habit grid: one boolean per day for the last `days` days (oldest first). */
export function habitDays(grid: DayLog[], pred: (d: DayLog) => boolean, days = 30): boolean[] {
  const tail = grid.slice(-days).map(pred)
  return [...Array(Math.max(0, days - tail.length)).fill(false), ...tail]
}

/** Count of matching days in the Monday-based week containing `today`. */
export function countThisWeek(days: Record<ISODate, DayLog>, today: ISODate, pred: (d: DayLog) => boolean): number {
  return weekOf(today).filter((d) => d <= today && days[d] && pred(days[d])).length
}

/** Fraction of the way from the goal's start weight to the goal weight (0..1). */
export function goalProgress(startWeight: number, goalWeight: number | null, current: number): number | null {
  if (goalWeight == null || goalWeight === startWeight) return null
  return Math.min(1, Math.max(0, (startWeight - current) / (startWeight - goalWeight)))
}

export interface BodyCompositionRow {
  date: ISODate
  /** Body fat (%). */
  pct: number
  weight: number | null
  /** Fat and lean mass (kg); null without a scale weight that day. */
  fatMass: number | null
  leanMass: number | null
}

/** Days with a body-fat measurement, oldest first, with fat and lean mass derived from that day's scale weight. */
export function bodyComposition(days: Record<ISODate, Pick<DayLog, 'date' | 'scaleWeight' | 'fatPercent'>>): BodyCompositionRow[] {
  return Object.values(days)
    .filter((d) => d.fatPercent != null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      pct: d.fatPercent!,
      weight: d.scaleWeight,
      fatMass: d.scaleWeight != null ? (d.scaleWeight * d.fatPercent!) / 100 : null,
      leanMass: d.scaleWeight != null ? d.scaleWeight * (1 - d.fatPercent! / 100) : null,
    }))
}

export interface HoldingStatus {
  /** Logged nutrition days / weigh-ins in the last `windowDays` days. */
  nutritionDays: number
  weighIns: number
  windowDays: number
  needNutrition: number
  needWeighIns: number
  /** Logged days in the longer averaging window. */
  loggedLong: number
  longWindow: number
  needLong: number
  /** True when today's data allows an expenditure update. */
  canUpdate: boolean
}

/**
 * Mirrors the expenditure engine's update condition for the latest day (for UI explanations). With the engine's
 * `updated` series, its last flag decides instead (no days = not holding). Wave 2: `holdingStatus(s.grid, p, s.updated)`.
 */
export function holdingStatus(
  grid: DayLog[],
  p: Pick<ExpenditureParams, 'holdWindowDays' | 'minNutritionDaysPerWindow' | 'minWeighInsPerWindow' | 'windowK' | 'minLoggedDays' | 'warmupDays'>,
  updated?: readonly boolean[],
): HoldingStatus {
  const week = grid.slice(-p.holdWindowDays)
  const nutritionDays = week.filter(hasValidCalories).length
  const weighIns = week.filter((d) => d.scaleWeight != null).length
  const loggedLong = grid.slice(-p.windowK).filter(hasValidCalories).length
  return {
    nutritionDays,
    weighIns,
    windowDays: p.holdWindowDays,
    needNutrition: p.minNutritionDaysPerWindow,
    needWeighIns: p.minWeighInsPerWindow,
    loggedLong,
    longWindow: p.windowK,
    needLong: p.minLoggedDays,
    canUpdate:
      (updated ? updated.length === 0 || updated[updated.length - 1] : undefined) ??
      (grid.length > p.warmupDays && nutritionDays >= p.minNutritionDaysPerWindow && weighIns >= p.minWeighInsPerWindow && loggedLong >= p.minLoggedDays),
  }
}

/** Fewest days between two check-ins when a check-in weekday is set; closer than this, the one a week later counts. */
export const MIN_CHECK_IN_GAP = 4

/**
 * Date the next check-in is due. Without a weekday (0 = Monday … 6 = Sunday): 7 days after the last one. With one:
 * the first such weekday at least `MIN_CHECK_IN_GAP` days after the last check-in (4–10 days, 7 in the steady rhythm).
 */
export function nextCheckInDue(setOn: ISODate, weekday?: number | null): ISODate {
  if (weekday == null) return addDays(setOn, 7)
  const from = addDays(setOn, MIN_CHECK_IN_GAP)
  return addDays(from, (weekday - weekdayIndex(from) + 7) % 7)
}

/** Days until the next weekly check-in (0 = due today). */
export function daysUntilCheckIn(setOn: ISODate | null | undefined, today: ISODate, weekday?: number | null): number {
  if (!setOn) return 0
  return Math.max(0, daysBetween(today, nextCheckInDue(setOn, weekday)))
}
