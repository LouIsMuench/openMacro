import type { ISODate } from './types'

const DAY_MS = 86_400_000

/** Parse `YYYY-MM-DD` as a UTC midnight timestamp (avoids DST/timezone drift). */
export function toUtcMs(date: ISODate): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function fromUtcMs(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10)
}

export function addDays(date: ISODate, n: number): ISODate {
  return fromUtcMs(toUtcMs(date) + n * DAY_MS)
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS)
}

/** Monday-first weekday index (0 = Mon … 6 = Sun) of an ISO date. */
export const weekdayIndex = (date: ISODate): number => (new Date(toUtcMs(date)).getUTCDay() + 6) % 7

/** Inclusive contiguous list of dates from `start` to `end`. */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  for (let ms = toUtcMs(start), stop = toUtcMs(end); ms <= stop; ms += DAY_MS) out.push(fromUtcMs(ms))
  return out
}

export function todayISO(now: Date = new Date()): ISODate {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${String(now.getFullYear()).padStart(4, '0')}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Earliest date an import may carry. */
export const MIN_IMPORT_DATE: ISODate = '2000-01-01'

/**
 * Imports: a real calendar date `YYYY-MM-DD` (no 2024-13-45) between 2000-01-01 and tomorrow. Anything else
 * is a broken row — one far-off date would otherwise build a grid of millions of days.
 */
export function isPlausibleDate(date: string, today: ISODate = todayISO()): date is ISODate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return false
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return fromUtcMs(ms) === date && date >= MIN_IMPORT_DATE && date <= addDays(today, 1)
}
