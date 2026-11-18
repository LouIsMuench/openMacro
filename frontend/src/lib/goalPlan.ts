import { projectGoalDate } from './coaching'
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

/**
 * When the goal weight would be reached at this rate, or null when there is no such date. Same rule as the
 * overview (`projectGoalDate`): null when the goal is already reached, has no rate, lies in the other
 * direction or is more than `MAX_PROJECTION_WEEKS` away.
 */
export function projectedEndDate(trendWeight: number, goalWeight: number | null, ratePct: number, today: ISODate): ISODate | null {
  const p = projectGoalDate(trendWeight, ratePct, goalWeight, today)
  return p.status === 'on-track' ? p.date : null
}
