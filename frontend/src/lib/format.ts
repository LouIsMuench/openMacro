import type { ISODate } from './types'

const LOCALE = 'en-US'

/**
 * Parses user input. Accepts a decimal point or a decimal comma ("85.5", "85,5") and thousands
 * separators in English notation ("1,500", "1,500.5"). Empty / invalid → null.
 */
export function parseNum(s: string): number | null {
  let t = s.trim().replace(/\s/g, '')
  if (!t) return null
  if (t.includes('.') && t.includes(',')) t = t.replace(/,/g, '') // "1,500.5"
  else if (/^-?\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '') // "1,500" / "12,345,678"
  else t = t.replace(',', '.') // "85,5"
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export const fmt0 = (n: number | null | undefined) => (n == null ? '–' : Math.round(n).toLocaleString(LOCALE))
export const fmt1 = (n: number | null | undefined) =>
  n == null ? '–' : (Math.round(n * 10) / 10).toLocaleString(LOCALE, { maximumFractionDigits: 1 })
/** Exactly one decimal ("86.0") — body weight and body fat, like the reference app. */
export const kg1 = (n: number | null | undefined) =>
  n == null ? '–' : n.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
/** Value with an explicit sign and a typographic minus ("+120", "−45", "0"), formatted by `f`. */
export const signed = (v: number, f: (n: number) => string = fmt0) => (v > 0 ? `+${f(v)}` : v < 0 ? `−${f(-v)}` : f(0))

export function isoToLocalDate(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(y, m - 1, day)
}

const DATE_STYLES = {
  /** "Sep 18" */
  short: { day: 'numeric', month: 'short' },
  /** "Sep 18, 2026" */
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  /** "Fri, Sep 18" */
  weekday: { weekday: 'short', day: 'numeric', month: 'short' },
  /** "Fri, Sep 18, 2026" */
  weekdayYear: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  /** "Friday, September 18, 2026" */
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  /** "September 2026" */
  month: { month: 'long', year: 'numeric' },
  /** "Sep 26" (chart ticks) */
  monthShort: { month: 'short', year: '2-digit' },
  /** "Fri" */
  dayName: { weekday: 'short' },
  /** "F" */
  dayLetter: { weekday: 'narrow' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

export type DateStyle = keyof typeof DATE_STYLES
const formatters = new Map<DateStyle, Intl.DateTimeFormat>()

/** Formats an ISO date in one of the app's date styles (formatters are created once and reused). */
export function formatDate(d: ISODate, style: DateStyle): string {
  let f = formatters.get(style)
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, DATE_STYLES[style])
    formatters.set(style, f)
  }
  return f.format(isoToLocalDate(d))
}

/** "Today" / "Yesterday" / "Tomorrow", otherwise "Fri, Sep 18". */
export function formatDayLabel(d: ISODate, today: ISODate): string {
  const diff = Math.round((isoToLocalDate(d).getTime() - isoToLocalDate(today).getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff === 1) return 'Tomorrow'
  return formatDate(d, 'weekday')
}
