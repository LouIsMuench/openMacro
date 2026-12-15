import { addDays, dateRange, weekdayIndex } from './dates'
import type { ISODate } from './types'

/** First day (`YYYY-MM-01`) of the month `date` lies in. */
export const monthStart = (date: ISODate): ISODate => `${date.slice(0, 7)}-01`

/** First day of the month `n` months after the month of `date` (negative = earlier). */
export function addMonths(date: ISODate, n: number): ISODate {
  const y = Number(date.slice(0, 4))
  const m = Number(date.slice(5, 7)) - 1 + n
  const year = y + Math.floor(m / 12)
  const month = ((m % 12) + 12) % 12
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-01`
}

/**
 * Calendar page of a month: full weeks Monday – Sunday, starting with the week of the 1st and ending with the
 * week of the last day. Days of the neighbouring months fill the first and last week (`inMonth: false`).
 */
export function monthGrid(month: ISODate): { date: ISODate; inMonth: boolean }[][] {
  const first = monthStart(month)
  const last = addDays(addMonths(first, 1), -1)
  const start = addDays(first, -weekdayIndex(first))
  const end = addDays(last, 6 - weekdayIndex(last))
  const days = dateRange(start, end).map((date) => ({ date, inMonth: date.slice(0, 7) === first.slice(0, 7) }))
  const weeks: { date: ISODate; inMonth: boolean }[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  return weeks
}

/** Dates mode: a tap adds the day or takes it out again. Sorted, no duplicates. */
export function toggleDate(selected: readonly ISODate[], date: ISODate): ISODate[] {
  return selected.includes(date) ? selected.filter((d) => d !== date) : [...selected, date].sort()
}

/**
 * Ranges mode: the first tap sets the anchor, the second adds every day from the anchor to it (either order).
 * A tap on a selected day without an anchor takes that day out. `blocked` days (the source day) are never added.
 */
export function tapRange(
  state: { selected: readonly ISODate[]; anchor: ISODate | null },
  date: ISODate,
  blocked: readonly ISODate[] = [],
): { selected: ISODate[]; anchor: ISODate | null } {
  const { selected, anchor } = state
  if (anchor == null) {
    if (selected.includes(date)) return { selected: selected.filter((d) => d !== date), anchor: null }
    return { selected: [...selected], anchor: date }
  }
  const span = anchor <= date ? dateRange(anchor, date) : dateRange(date, anchor)
  const merged = new Set([...selected, ...span.filter((d) => !blocked.includes(d))])
  return { selected: [...merged].sort(), anchor: null }
}
