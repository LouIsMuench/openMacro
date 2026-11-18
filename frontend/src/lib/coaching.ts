import { roundE } from './format'
import { locale, t } from '../i18n'
import { sanitizeSteps } from './cleaning'
import { KCAL_PER_KG } from './coachedProgram'
import { addDays, daysBetween } from './dates'
import { kgPerWeek as kgPerWeekOf } from './goalPlan'
import { weekOf } from './insights'
import type { DayLog, ISODate } from './types'
import { hasLoggedCalories } from './weekSummary'

/**
 * Coaching insights (Phase 5): why the targets changed at a check-in, when the goal weight will be
 * reached, and a neutral weekly summary. Pure functions — no store, no clock.
 */

// ---------------------------------------------------------------- 5.1 check-in report

export interface CheckInSide {
  kcal: number
  /** Expenditure and trend weight the targets were based on, and the goal rate (% / week). */
  tdee?: number
  trendWeight?: number
  goalRate?: number
}

export interface CheckInExplanation {
  /** Change of the calorie target (kcal/day). */
  total: number
  /** Parts that add up to `total`: expenditure change, trend-weight change (the goal deficit/surplus
   *  scales with body weight) and goal-rate change. `null` parts = previous basis unknown. */
  expenditure: number | null
  weight: number | null
  goalRate: number | null
}

/**
 * Splits the calorie change of a check-in into its causes, using targetKcal = tdee + rate · weight · 7500/700.
 * The three parts are rounded individually; any rounding remainder goes to the largest part, so the parts
 * always add up to the shown total.
 */
export function explainCheckIn(prev: CheckInSide | null, next: Required<CheckInSide>): CheckInExplanation {
  const total = next.kcal - (prev?.kcal ?? next.kcal)
  if (!prev || prev.tdee == null || prev.trendWeight == null || prev.goalRate == null) {
    return { total, expenditure: null, weight: null, goalRate: null }
  }
  const k = KCAL_PER_KG / 700
  const parts = [next.tdee - prev.tdee, prev.goalRate * (next.trendWeight - prev.trendWeight) * k, (next.goalRate - prev.goalRate) * next.trendWeight * k].map(
    Math.round,
  )
  const rest = total - parts.reduce((a, b) => a + b, 0)
  if (rest) {
    let big = 0
    parts.forEach((p, i) => {
      if (Math.abs(p) > Math.abs(parts[big])) big = i
    })
    parts[big] += rest
  }
  return { total, expenditure: parts[0], weight: parts[1], goalRate: parts[2] }
}

/** One line for the check-in report, e.g. "Targets −45 kcal: expenditure −30 · goal rate −15". */
export function describeCheckIn(e: CheckInExplanation): string {
  const s = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toLocaleString(locale())}`
  const head = e.total === 0 ? t('Calorie target unchanged') : t('Calorie target {n} {unit}', { n: s(roundE(e.total)) })
  if (e.expenditure == null) return head
  const parts = (
    [
      [t('expenditure'), e.expenditure],
      [t('weight change'), e.weight],
      [t('goal rate'), e.goalRate],
    ] as const
  )
    .filter(([, v]) => v !== 0)
    .map(([label, v]) => `${label} ${s(roundE(v!))}`)
  return parts.length ? `${head}: ${parts.join(' · ')}` : head
}

// ---------------------------------------------------------------- 5.2 goal projection

export type GoalProjection =
  | { status: 'on-track'; date: ISODate; weeks: number; kgPerWeek: number }
  | { status: 'reached' | 'no-goal' | 'no-rate' | 'wrong-direction' }

/** Weeks beyond which a projection is not shown (it would be meaningless). */
export const MAX_PROJECTION_WEEKS = 260

/**
 * When the trend weight reaches the goal weight at the planned rate (% of the current trend weight per
 * week, applied linearly – the same simplification the coached targets use).
 */
export function projectGoalDate(trendWeight: number, ratePctPerWeek: number, goalWeight: number | null, today: ISODate): GoalProjection {
  if (goalWeight == null) return { status: 'no-goal' }
  const remaining = goalWeight - trendWeight
  if (Math.abs(remaining) < 0.05) return { status: 'reached' }
  if (ratePctPerWeek === 0) return { status: 'no-rate' }
  const kgPerWeek = kgPerWeekOf(ratePctPerWeek, trendWeight)
  if (Math.sign(kgPerWeek) !== Math.sign(remaining)) return { status: 'wrong-direction' }
  const weeks = remaining / kgPerWeek
  if (weeks > MAX_PROJECTION_WEEKS) return { status: 'no-rate' }
  return { status: 'on-track', date: addDays(today, Math.ceil(weeks * 7)), weeks, kgPerWeek }
}

// ---------------------------------------------------------------- 5.3 weekly report

export interface WeeklyReport {
  start: ISODate
  end: ISODate
  loggedDays: number
  /** Averages over logged days (null when nothing was logged). */
  avgKcal: number | null
  avgProtein: number | null
  targetKcal: number | null
  weighIns: number
  /** Trend weight at the end of the previous week and of this week. */
  trendStart: number | null
  trendEnd: number | null
  trendChange: number | null
  avgSteps: number | null
}

/** Calorie target active at `end`: the latest check-in on or before it (stored order), else `fallback`. */
export function weekEndTarget(
  checkIns: readonly { date: ISODate; after: { kcal: number } }[],
  end: ISODate | undefined,
  fallback: number | null,
): number | null {
  const past = end ? [...checkIns].reverse().find((c) => c.date <= end)?.after.kcal : undefined
  return past ?? fallback
}

/** The Monday of the last complete week before `today`. */
export const lastWeekStart = (today: ISODate): ISODate => weekOf(addDays(today, -7))[0]

/**
 * Summary of the Monday-based week starting at `weekStart`. `grid` and `trend` are the contiguous
 * day grid and trend weight series (same length, oldest first).
 */
export function weeklyReport(grid: DayLog[], trend: (number | null)[], weekStart: ISODate, targetKcal: number | null = null): WeeklyReport | null {
  if (!grid.length) return null
  const start = weekStart
  const end = addDays(start, 6)
  const first = grid[0].date
  const idx = (d: ISODate) => daysBetween(first, d)
  const days = grid.filter((d) => d.date >= start && d.date <= end)
  if (!days.length) return null
  const logged = days.filter(hasLoggedCalories)
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
  const at = (d: ISODate) => {
    const i = Math.min(idx(d), trend.length - 1)
    return i >= 0 ? (trend[i] ?? null) : null
  }
  const trendStart = at(addDays(start, -1))
  const trendEnd = at(end)
  return {
    start,
    end,
    loggedDays: logged.length,
    avgKcal: avg(logged.map((d) => d.calories!)),
    avgProtein: avg(logged.map((d) => d.protein ?? 0)),
    targetKcal,
    weighIns: days.filter((d) => d.scaleWeight != null).length,
    trendStart,
    trendEnd,
    trendChange: trendStart != null && trendEnd != null ? Math.round((trendEnd - trendStart) * 100) / 100 : null,
    avgSteps: avg(days.map((d) => sanitizeSteps(d.steps)).filter((s): s is number => s != null)),
  }
}
