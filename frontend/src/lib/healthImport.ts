import { readingsOf, replaceSourceReadings, timeOf, type WeighIn } from './weighIns'
import { emptyDay, type AppData } from './appState'
import { isPartialDay, MIN_VALID_STEPS } from './cleaning'
import { isPlausibleDate, todayISO } from './dates'
import type { DayLog, HealthField, ISODate } from './types'
import { isPlausibleKg } from './units'

/** Largest file any import reads (health CSV, spreadsheet exports). */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024

/** Rejects a file over MAX_IMPORT_BYTES before it is read. */
export function assertImportSize(file: { name: string; size: number }) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error(`${file.name}: file is larger than 50 MB.`)
}

/**
 * Merges data from a health store (Health Connect in the Android app, or a CSV export) into the days.
 *
 * - Steps: one total per local day (Health Connect's daily aggregate already removes phone/watch
 *   double counting). Totals below 1,000 are sensor dropouts → not imported (CLAUDE.md rule).
 * - Weight: the day's FIRST measurement (morning weigh-in), timestamps converted to the local date.
 * - Body fat: only together with a weight on the same day, like a manual weigh-in.
 * - Your own values are never overwritten: a value counts as yours unless the day marks it as
 *   health-imported (`sources`); a manual edit removes that mark. Imported values are refreshed.
 * - Idempotent: importing the same range again changes nothing.
 */

export interface HealthInput {
  /** Daily step totals; `date` = local calendar day. */
  steps?: { date: ISODate; count: number }[]
  /** Individual measurements with ISO timestamps. */
  /** `untimed`: the source only knew the day (CSV with plain dates). */
  weights?: { time: string; kg: number; untimed?: boolean }[]
  bodyFat?: { time: string; percent: number }[]
  /** Energy consumed per local day (Health Connect's daily total), for people who log food in another app. */
  calories?: { date: ISODate; kcal: number }[]
}

export interface HealthChanges {
  weights: number
  steps: number
  bodyFat: number
  calories: number
  skippedManual: number
  /** Days with new or changed workouts (Health Connect only, lib/healthWorkouts). */
  workouts?: number
}

/** Local calendar date of an ISO timestamp (Health Connect reports UTC instants). */
export const localDate = (iso: string): ISODate => todayISO(new Date(iso))

/** First value per local day. */
function firstPerDay<T extends { time: string }>(xs: T[]): Map<ISODate, T> {
  const out = new Map<ISODate, T>()
  for (const x of [...xs].sort((a, b) => Date.parse(a.time) - Date.parse(b.time))) {
    const d = localDate(x.time)
    if (!out.has(d)) out.set(d, x)
  }
  return out
}

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits

export function mergeHealthData(data: AppData, input: HealthInput, now = Date.now()): { data: AppData; changes: HealthChanges } {
  const days = { ...data.days }
  const changes: HealthChanges = { weights: 0, steps: 0, bodyFat: 0, calories: 0, skippedManual: 0 }
  let startDate = data.startDate
  const today = todayISO(new Date(now))

  const put = (date: ISODate, field: HealthField, value: number) => {
    if (!isPlausibleDate(date, today)) return false
    const day: DayLog = days[date] ?? emptyDay(date)
    const current = day[field]
    // Any import marker (Health Connect, OpenGym) means "imported": newer imports may refresh it.
    const mine = current != null && day.sources?.[field] == null
    if (mine) {
      if (current !== value) changes.skippedManual++
      return false
    }
    if (current === value && day.sources?.[field] === 'health') return false
    days[date] = { ...day, [field]: value, sources: { ...day.sources, [field]: 'health' } }
    if (!startDate || date < startDate) startDate = date
    return true
  }

  for (const s of input.steps ?? []) {
    const count = Math.round(s.count)
    if (count < MIN_VALID_STEPS) continue
    if (put(s.date, 'steps', count)) changes.steps++
  }
  // Weigh-ins: every reading of a day with its time; they replace earlier health readings of that day only.
  // Your own readings stay and keep deciding the day value (lib/weighIns).
  const mode = data.settings?.weightDaily
  const perDay = new Map<ISODate, WeighIn[]>()
  for (const w of [...(input.weights ?? [])].sort((a, b) => Date.parse(a.time) - Date.parse(b.time))) {
    if (!isPlausibleKg(w.kg) || Number.isNaN(Date.parse(w.time))) continue
    const date = localDate(w.time)
    if (!isPlausibleDate(date, today)) continue
    const list = perDay.get(date) ?? []
    const at = w.untimed ? null : timeOf(w.time)
    if (list.some((r) => r.at === at && r.kg === round(w.kg, 2))) continue // the same sample twice
    perDay.set(date, [...list, { at, kg: round(w.kg, 2) }])
  }
  for (const [date, readings] of perDay) {
    const day: DayLog = days[date] ?? emptyDay(date)
    const next = replaceSourceReadings(day, 'health', readings, mode)
    const own = readingsOf(day).some((r) => !r.src)
    if (own && !readings.some((r) => r.kg === day.scaleWeight)) changes.skippedManual++
    if (
      next.scaleWeight === day.scaleWeight &&
      JSON.stringify(next.weighIns) === JSON.stringify(day.weighIns) &&
      next.sources?.scaleWeight === day.sources?.scaleWeight
    )
      continue
    days[date] = next
    if (!own) changes.weights++
    if (!startDate || date < startDate) startDate = date
  }
  // Calories: only for days with no food entries of your own — there the totals come from the entries
  // (lib/foodLog recomputeDays, which also drops the import marker). This is what makes expenditure work for
  // someone who logs their food in another app and only wants the TDEE here.
  const loggedDates = new Set(data.foodLogs.map((l) => l.date))
  for (const c of input.calories ?? []) {
    const kcal = Math.round(c.kcal)
    if (!(kcal > 0) || loggedDates.has(c.date)) continue
    if (!put(c.date, 'calories', kcal)) continue
    days[c.date] = { ...days[c.date], isPartial: isPartialDay(kcal) }
    changes.calories++
  }
  for (const [date, f] of firstPerDay(input.bodyFat ?? [])) {
    if (!(f.percent > 0 && f.percent < 70) || days[date]?.scaleWeight == null) continue
    if (put(date, 'fatPercent', round(f.percent, 1))) changes.bodyFat++
  }

  const changed = changes.steps + changes.weights + changes.bodyFat + changes.calories > 0
  return { data: changed ? { ...data, days, startDate, updatedAt: now } : data, changes }
}

/**
 * Parses a simple CSV export (e.g. from a Health Connect/Google Fit export app) with a date column and
 * any of: steps, weight (kg), body fat (%). Header names are matched loosely; `;` or `,` separated.
 */
export function parseHealthCsv(text: string): HealthInput {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return {}
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const cells = (l: string) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''))
  const head = cells(lines[0]).map((h) => h.toLowerCase())
  const col = (re: RegExp) => head.findIndex((h) => re.test(h))
  const iDate = col(/^(date|day|datum|time|timestamp)/)
  const iSteps = col(/step|schritt/)
  const iWeight = col(/weight|gewicht/)
  const iFat = col(/fat|fett/)
  if (iDate < 0) throw new Error('No date column found (expected a header like "date").')
  const num = (s: string | undefined) => {
    if (!s) return null
    const n = Number(s.replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  const out: Required<Omit<HealthInput, 'calories'>> = { steps: [], weights: [], bodyFat: [] }
  for (const line of lines.slice(1)) {
    const c = cells(line)
    const raw = c[iDate]
    if (!raw) continue
    // Plain dates are local days; give them a midday time so the local date can't shift.
    const time = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw
    if (Number.isNaN(Date.parse(time))) continue
    const date = localDate(time)
    if (!isPlausibleDate(date)) continue
    const steps = iSteps >= 0 ? num(c[iSteps]) : null
    const kg = iWeight >= 0 ? num(c[iWeight]) : null
    const fat = iFat >= 0 ? num(c[iFat]) : null
    if (steps != null) out.steps.push({ date, count: steps })
    if (kg != null) out.weights.push({ time, kg, ...(time !== raw ? { untimed: true } : {}) })
    if (fat != null) out.bodyFat.push({ time, percent: fat })
  }
  return out
}
