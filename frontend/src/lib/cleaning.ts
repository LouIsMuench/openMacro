import { daysBetween } from './dates'
import type { DayLog, ISODate } from './types'

export const MIN_VALID_STEPS = 1000
export const PARTIAL_KCAL_THRESHOLD = 800
export const ISOLATION_GAP_DAYS = 180
export const DEFAULT_BASELINE_STEPS = 7815

/**
 * Isolated early weigh-in cutoff: returns the first date after the last gap of more than
 * `gapDays` between consecutive activity dates, or `null` if tracking was never interrupted that long.
 */
export function detectTrackingStart(activityDates: ISODate[], gapDays = ISOLATION_GAP_DAYS): ISODate | null {
  const ds = [...new Set(activityDates)].sort()
  let cutoff: ISODate | null = null
  for (let i = 1; i < ds.length; i++) {
    if (daysBetween(ds[i - 1], ds[i]) > gapDays) cutoff = ds[i]
  }
  return cutoff
}

/** Step counts below 1000 (incl. 0) are sensor dropouts. */
export function sanitizeSteps(steps: number | null | undefined): number | null {
  return steps == null || !Number.isFinite(steps) || steps < MIN_VALID_STEPS ? null : steps
}

export function isPartialDay(calories: number | null | undefined): boolean {
  return calories != null && calories > 0 && calories < PARTIAL_KCAL_THRESHOLD
}

/**
 * A day counts as logged for the week list and the weekly report when it has any calories – partial days
 * included. The expenditure engine and the check-in use the stricter `hasValidCalories` below.
 */
export const hasLoggedCalories = (d: { calories?: number | null }): boolean => (d.calories ?? 0) > 0

/** True when a day's calories may feed the expenditure model (user overrides win over auto-detection). */
export function hasValidCalories(day: Pick<DayLog, 'calories' | 'isPartial' | 'markedComplete' | 'markedIncomplete'>): boolean {
  if (day.markedIncomplete) return false
  return day.calories != null && day.calories > 0 && (!day.isPartial || day.markedComplete === true)
}
