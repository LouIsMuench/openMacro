import { addDays } from './dates'
import type { ISODate } from './types'

/** Pure helpers for the goal editor: rates in kg and % body weight, the pace label and the projected end date. */

/** Weekly change in kg for a rate in % body weight per week. */
export const kgPerWeek = (ratePct: number, trendWeight: number) => (ratePct / 100) * trendWeight

/** A month counts as four weeks (as in the reference app: 1.1 kg/week → 4.4 kg/month). */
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
 * When the goal weight would be reached at this rate (linear, from the current trend weight), or null when it
 * never will be (no rate, or the goal lies in the other direction).
 */
export function projectedEndDate(trendWeight: number, goalWeight: number | null, ratePct: number, today: ISODate): ISODate | null {
  if (goalWeight == null || !ratePct) return null
  const perWeek = kgPerWeek(ratePct, trendWeight)
  const weeks = (goalWeight - trendWeight) / perWeek
  if (!Number.isFinite(weeks) || weeks <= 0) return null
  return addDays(today, Math.ceil(weeks * 7))
}

/** Change of a weekly average for "What changed?": direction and absolute amount. */
export function change(before: number | null | undefined, after: number): { dir: 'up' | 'down' | 'same'; by: number } {
  if (before == null) return { dir: 'same', by: 0 }
  const d = Math.round(after - before)
  return d > 0 ? { dir: 'up', by: d } : d < 0 ? { dir: 'down', by: -d } : { dir: 'same', by: 0 }
}
