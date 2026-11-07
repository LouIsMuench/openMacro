import type { DayLog, ImportSource, WeighIn } from './types'

export type { WeighIn }

/**
 * Several weigh-ins a day, each with its time (idea from openGym, own implementation).
 *
 * `day.scaleWeight` stays the one value everything reads (trend, expenditure, charts, sync). The single
 * readings live beside it in `day.weighIns` — only when there is more than one, or one with a time; a day
 * with one untimed weigh-in keeps the old shape. The day value is picked from the readings by the profile's
 * choice (`settings.weightDaily`: first of the day — the default, a morning weight is the one worth
 * comparing —, average or last).
 *
 * Your own values always win: if a day has a reading you entered yourself (no `src`), only those count for
 * the day value. Imports (Health Connect, openGym) replace only their own readings.
 */

export type DailyWeight = 'first' | 'avg' | 'last'
export const DAILY_WEIGHTS: DailyWeight[] = ['first', 'avg', 'last']

const round2 = (v: number) => Math.round(v * 100) / 100
/** Readings without a time sort as noon. */
const minuteOf = (r: WeighIn) => {
  const m = r.at ? /^(\d{2}):(\d{2})$/.exec(r.at) : null
  return m ? +m[1] * 60 + +m[2] : 12 * 60
}
export const byTime = (a: WeighIn, b: WeighIn) => minuteOf(a) - minuteOf(b)

/** The day's readings, oldest first (a day from before has its one weigh-in as a single reading). */
export function readingsOf(day: Pick<DayLog, 'scaleWeight' | 'weighIns' | 'sources'> | undefined): WeighIn[] {
  if (!day) return []
  if (day.weighIns?.length) return [...day.weighIns].sort(byTime)
  if (day.scaleWeight == null) return []
  const src = day.sources?.scaleWeight
  return [{ at: null, kg: day.scaleWeight, ...(src ? { src } : {}) }]
}

/** The readings that decide the day value: your own if there are any, otherwise all. */
const deciding = (readings: WeighIn[]) => {
  const own = readings.filter((r) => !r.src)
  return own.length ? own : readings
}

/** The day value and the reading it came from (null for an average or no readings). */
export function dailyWeight(readings: WeighIn[], mode: DailyWeight = 'first'): { kg: number | null; from: WeighIn | null } {
  const pool = deciding([...readings].sort(byTime))
  if (!pool.length) return { kg: null, from: null }
  if (mode === 'avg') {
    const kg = round2(pool.reduce((a, r) => a + r.kg, 0) / pool.length)
    return { kg, from: pool.length === 1 ? pool[0] : null }
  }
  const from = mode === 'last' ? pool[pool.length - 1] : pool[0]
  return { kg: from.kg, from }
}

/** The day with these readings: `weighIns`, the day value and its import marker set consistently. */
export function withReadings<D extends DayLog>(day: D, readings: WeighIn[], mode: DailyWeight = 'first'): D {
  const sorted = [...readings].sort(byTime)
  const next: D = { ...day }
  const sources = { ...day.sources }
  delete sources.scaleWeight
  if (!sorted.length) {
    next.scaleWeight = null
    next.fatPercent = null // body fat belongs to a weigh-in
    delete next.weighIns
  } else {
    const { kg, from } = dailyWeight(sorted, mode)
    next.scaleWeight = kg
    if (sorted.length === 1 && sorted[0].at == null) delete next.weighIns
    else next.weighIns = sorted
    // Imported when no own reading decides it: the source of the picked reading, or of all of them for an average.
    const pool = deciding(sorted)
    const src = from?.src ?? (pool.every((r) => r.src && r.src === pool[0].src) ? pool[0].src : undefined)
    if (src) sources.scaleWeight = src
  }
  if (Object.keys(sources).length) next.sources = sources
  else delete next.sources
  return next
}

/** Replaces the readings of one source (Health Connect, openGym) and keeps all others. */
export function replaceSourceReadings<D extends DayLog>(day: D, src: ImportSource, readings: Omit<WeighIn, 'src'>[], mode: DailyWeight = 'first'): D {
  const kept = readingsOf(day).filter((r) => r.src !== src)
  return withReadings(day, [...kept, ...readings.map((r) => ({ ...r, src }))], mode)
}

/**
 * A weight typed by hand for the day. It becomes your own reading, which then decides the day value:
 * an own reading that is already there is corrected (the picked one, or all of them for an average),
 * imported readings stay for reference. `null` removes every reading of the day.
 */
export function setOwnWeight<D extends DayLog>(day: D, kg: number | null, mode: DailyWeight = 'first'): D {
  if (kg == null) return withReadings(day, [], mode)
  const readings = readingsOf(day)
  if (day.scaleWeight === kg && readings.length > 1) return day // saved without a change
  const own = readings.filter((r) => !r.src)
  const imported = readings.filter((r) => r.src)
  let nextOwn: WeighIn[]
  if (!own.length) nextOwn = [{ at: null, kg }]
  else if (mode === 'avg') nextOwn = [{ at: own.length === 1 ? own[0].at : null, kg }]
  else {
    const picked = dailyWeight(own, mode).from!
    nextOwn = own.map((r) => (r === picked ? { ...r, kg } : r))
  }
  return withReadings(day, [...imported, ...nextOwn], mode)
}

/** Recomputes every day with several readings after the daily-value choice changed. */
export function applyDailyWeight(days: Record<string, DayLog>, mode: DailyWeight): Record<string, DayLog> {
  let changed = false
  const out: Record<string, DayLog> = {}
  for (const [date, day] of Object.entries(days)) {
    if (!day.weighIns?.length) {
      out[date] = day
      continue
    }
    const next = withReadings(day, day.weighIns, mode)
    changed ||= next.scaleWeight !== day.scaleWeight || next.sources?.scaleWeight !== day.sources?.scaleWeight
    out[date] = next
  }
  return changed ? out : days
}

/** Local 'HH:MM' of an instant. */
export function timeOf(iso: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
