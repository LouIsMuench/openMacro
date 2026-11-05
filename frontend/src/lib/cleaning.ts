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

/** True when a day's calories may feed the expenditure model (user overrides win over auto-detection). */
export function hasValidCalories(day: Pick<DayLog, 'calories' | 'isPartial' | 'markedComplete' | 'markedIncomplete'>): boolean {
  if (day.markedIncomplete) return false
  return day.calories != null && day.calories > 0 && (!day.isPartial || day.markedComplete === true)
}

/** Mean of valid step counts, falling back to `fallback` when none exist. */
export function baselineSteps(steps: (number | null)[], fallback = DEFAULT_BASELINE_STEPS): number {
  const valid = steps.filter((s): s is number => s != null && s >= MIN_VALID_STEPS)
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : fallback
}

/** Applies all cleaning rules to an already contiguous day grid (immutable). */
export function cleanDays(days: DayLog[]): DayLog[] {
  return days.map((d) => ({
    ...d,
    steps: sanitizeSteps(d.steps),
    calories: d.calories && d.calories > 0 ? d.calories : null,
    isPartial: isPartialDay(d.calories),
  }))
}
