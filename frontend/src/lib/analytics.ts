/** Pure helpers for the dashboard charts. */

/** Time ranges of the detail charts (series end = today). */
export const RANGES = [
  { key: '1W', days: 7 },
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: '6M', days: 182 },
  { key: '1Y', days: 365 },
  { key: 'All', days: Infinity },
] as const
export type RangeKey = (typeof RANGES)[number]['key']

/** Index of the first point inside the range (series end = last element). */
export function rangeStart(length: number, range: RangeKey): number {
  const days = RANGES.find((r) => r.key === range)!.days
  return Number.isFinite(days) ? Math.max(0, length - days) : 0
}

/**
 * Linear interpolation between known points (leading/trailing gaps stay empty), so sparse weigh-ins
 * still draw one continuous line.
 */
export function interpolateGaps(values: (number | null)[]): (number | null)[] {
  const out = [...values]
  let last = -1
  for (let i = 0; i < out.length; i++) {
    if (out[i] == null) continue
    if (last >= 0) for (let k = last + 1; k < i; k++) out[k] = out[last]! + ((out[i]! - out[last]!) * (k - last)) / (i - last)
    last = i
  }
  return out
}

/** Min/max over all non-null values of several series, padded so lines never touch the frame. */
export function extent(series: (number | null | undefined)[][], padFraction = 0.08, minSpan = 1): [number, number] | null {
  let lo = Infinity,
    hi = -Infinity
  for (const s of series)
    for (const v of s)
      if (v != null && Number.isFinite(v)) {
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
  if (lo === Infinity) return null
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2
    lo = mid - minSpan / 2
    hi = mid + minSpan / 2
  }
  const pad = (hi - lo) * padFraction
  return [lo - pad, hi + pad]
}

/** "Nice" axis ticks (1/2/5 × 10^n steps) covering [min, max]. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (!(max > min)) return [min]
  const span = max - min
  const mag = 10 ** Math.floor(Math.log10(span / target))
  // Step whose resulting tick count is closest to the target.
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).reduce((best, s) => (Math.abs(span / s - target) < Math.abs(span / best - target) ? s : best))
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6)
  return out
}

/** Builds an SVG path, breaking the line at nulls. */
export function linePath(values: (number | null)[], x: (i: number) => number, y: (v: number) => number): string {
  let d = ''
  let pen = false
  values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) {
      pen = false
      return
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
    pen = true
  })
  return d
}

export type Granularity = 'D' | 'W' | 'M'

export interface Buckets {
  /** First day of each bucket (Monday for weeks, the 1st for months). */
  dates: string[]
  /** Source indices belonging to each bucket. */
  members: number[][]
}

/** Groups a contiguous daily date list into day / ISO-week (Mon–Sun) / calendar-month buckets. */
export function bucketDates(dates: string[], g: Granularity): Buckets {
  if (g === 'D') return { dates: [...dates], members: dates.map((_, i) => [i]) }
  const out: Buckets = { dates: [], members: [] }
  let key = ''
  dates.forEach((d, i) => {
    const k = g === 'M' ? `${d.slice(0, 7)}-01` : mondayOf(d)
    if (k !== key) {
      key = k
      out.dates.push(k)
      out.members.push([])
    }
    out.members.at(-1)!.push(i)
  })
  return out
}

function mondayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = Date.UTC(y, m - 1, d)
  const dow = (new Date(t).getUTCDay() + 6) % 7
  return new Date(t - dow * 86_400_000).toISOString().slice(0, 10)
}

/** Mean of the non-null values per bucket (null when a bucket has none). */
export function aggregateMean(values: (number | null)[], b: Buckets): (number | null)[] {
  return b.members.map((idx) => {
    const v = idx.map((i) => values[i]).filter((x): x is number => x != null && Number.isFinite(x))
    return v.length ? v.reduce((a, c) => a + c, 0) / v.length : null
  })
}

/** True for a bucket if any member day is true (e.g. "expenditure updated at least once"). */
export function aggregateAny(flags: boolean[], b: Buckets): boolean[] {
  return b.members.map((idx) => idx.some((i) => flags[i]))
}

/** Y domain for charts: tight fit, or an expanded view with more context around the data. */
export function axisDomain(series: (number | null | undefined)[][], mode: 'fit' | 'expanded', minSpan: number): [number, number] | null {
  const dom = extent(series, 0.06, minSpan)
  if (!dom || mode === 'fit') return dom
  const span = dom[1] - dom[0]
  const pad = Math.max(span * 0.75, minSpan * 2)
  return [dom[0] - pad, dom[1] + pad]
}
