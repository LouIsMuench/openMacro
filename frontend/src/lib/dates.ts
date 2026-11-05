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

/** Inclusive contiguous list of dates from `start` to `end`. */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  for (let ms = toUtcMs(start), stop = toUtcMs(end); ms <= stop; ms += DAY_MS) out.push(fromUtcMs(ms))
  return out
}

export function todayISO(now: Date = new Date()): ISODate {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
