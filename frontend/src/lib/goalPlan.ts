import { addDays } from './dates'
import type { ISODate } from './types'

/** Pure helpers for the goal editor: rates in kg and % body weight, the pace label and the projected end date. */

/** Weekly change in kg for a rate in % body weight per week. */
export const kgPerWeek = (ratePct: number, trendWeight: number) => (ratePct / 100) * trendWeight

/** A month counts as four weeks (1.1 kg/week → 4.4 kg/month). */
export const WEEKS_PER_MONTH = 4

/** Rate (% body weight per week) for a weekly change in kg. */
export const rateFromKgPerWeek = (kg: number, trendWeight: number) => (trendWeight > 0 ? (kg / trendWeight) * 100 : 0)

export type Pace = 'slower' | 'moderate' | 'fast' | 'caution'

/** How demanding a rate is. Losing allows faster rates than gaining (gaining fast mostly adds fat). */
export function paceOf(ratePct: number): Pace {
  const r = Math.abs(ratePct)
  const [a, b, c] = ratePct < 0 ? [0.4, 0.8, 1.0] : [0.15, 0.35, 0.6]
  return r < a ? 'slower' : r <= b ? 'moderate' : r <= c ? 'fast' : 'caution'
}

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
  const perWeek = kgPerWeek(ratePctPerWeek, trendWeight)
  if (Math.sign(perWeek) !== Math.sign(remaining)) return { status: 'wrong-direction' }
  const weeks = remaining / perWeek
  if (weeks > MAX_PROJECTION_WEEKS) return { status: 'no-rate' }
  return { status: 'on-track', date: addDays(today, Math.ceil(weeks * 7)), weeks, kgPerWeek: perWeek }
}

/**
 * When the goal weight would be reached at this rate, or null when there is no such date. Same rule as the
 * overview (`projectGoalDate`): null when the goal is already reached, has no rate, lies in the other
 * direction or is more than `MAX_PROJECTION_WEEKS` away.
 */
export function projectedEndDate(trendWeight: number, goalWeight: number | null, ratePct: number, today: ISODate): ISODate | null {
  const p = projectGoalDate(trendWeight, ratePct, goalWeight, today)
  return p.status === 'on-track' ? p.date : null
}

/**
 * The weight at a target body fat, with the lean mass left as it is today: only fat is lost or gained.
 * null when a value is missing or outside 1 … 69 % (the range a weigh-in accepts).
 */
export function weightForBodyFat(trendWeight: number, fatNowPct: number, fatGoalPct: number): number | null {
  const ok = (p: number) => Number.isFinite(p) && p >= 1 && p < 70
  if (!(trendWeight > 0) || !ok(fatNowPct) || !ok(fatGoalPct)) return null
  return Math.round(((trendWeight * (1 - fatNowPct / 100)) / (1 - fatGoalPct / 100)) * 100) / 100
}
