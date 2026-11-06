import * as XLSX from 'xlsx'
import { detectTrackingStart, isPartialDay, sanitizeSteps } from './cleaning'
import { dateRange, todayISO } from './dates'
import type { DayLog, FoodItem, FoodLogEntry, ImportedDataset, ISODate, Nutrients } from './types'
import { t } from '../i18n'
import { isTrackerAppCsv, mergeIntoWorkbook, parseTrackerRows, type TrackerData } from './trackerImport'

/**
 * Client-side TrackerApp importer. Mirrors scripts/prepare_seed.py so that the browser
 * import of `TrackerApp-*.xlsx` / `TrackerApp-*.csv` yields the same dataset as the dev seed.
 */

export interface WorkbookData {
  weights: Map<ISODate, { scaleWeight: number; fatPercent: number | null }>
  macros: Map<ISODate, { calories: number | null; protein: number | null; carbs: number | null; fat: number | null }>
  steps: Map<ISODate, number | null>
  mfTrend: Map<ISODate, number | null>
  mfExpenditure: Map<ISODate, number | null>
}

export type CsvRow = Record<string, string>

const CORE_COLUMNS: Record<string, keyof Nutrients> = {
  'Calories (kcal)': 'calories',
  'Protein (g)': 'protein',
  'Carbs (g)': 'carbs',
  'Fat (g)': 'fat',
  'Alcohol (g)': 'alcohol',
  'Fiber (g)': 'fiber',
}
const LOG_META_COLUMNS = new Set(['Date', 'Time', 'Food Name', 'Serving Size', 'Serving Qty', 'Serving Weight (g)'])

const round2 = (v: number) => Math.round(v * 100) / 100

export function toNum(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).trim())
  return Number.isFinite(n) ? n : null
}

/** Accepts Excel serial numbers, `YYYY-MM-DD`, `M/D/YYYY`, `D.M.YYYY` and Date objects. */
export function toISODate(v: unknown): ISODate | null {
  if (v == null || v === '') return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : todayISO(v)
  if (typeof v === 'number') {
    // Excel 1900 date system: serial 25569 = 1970-01-01.
    return new Date(Math.round((v - 25569) * 86_400_000)).toISOString().slice(0, 10)
  }
  const s = String(v).trim()
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  const pad = (x: string) => x.padStart(2, '0')
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (m) return `${m[3]}-${pad(m[1])}-${pad(m[2])}`
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s)
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`
  return null
}

/** `04:00 PM` → `16:00`; already-24h values pass through. */
export function to24h(v: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/.exec((v ?? '').trim())
  if (!m) return null
  let h = Number(m[1]) % (m[3] ? 12 : 24)
  if (m[3]?.toUpperCase() === 'PM') h += 12
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

function sheetRows(wb: XLSX.WorkBook, name: string): Record<string, unknown>[] {
  const ws = wb.Sheets[name]
  return ws ? XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: true, defval: null }) : []
}

export function parseTrackerAppWorkbook(data: ArrayBuffer | Uint8Array): WorkbookData {
  const wb = XLSX.read(data, { type: 'array', cellDates: false })
  const out: WorkbookData = {
    weights: new Map(),
    macros: new Map(),
    steps: new Map(),
    mfTrend: new Map(),
    mfExpenditure: new Map(),
  }
  for (const r of sheetRows(wb, 'Scale Weight')) {
    const d = toISODate(r.Date),
      w = toNum(r['Weight (kg)'])
    if (d && w) out.weights.set(d, { scaleWeight: w, fatPercent: toNum(r['Fat Percent']) })
  }
  for (const r of sheetRows(wb, 'Calories & Macros')) {
    const d = toISODate(r.Date)
    if (d)
      out.macros.set(d, {
        calories: toNum(r['Calories (kcal)']),
        protein: toNum(r['Protein (g)']),
        carbs: toNum(r['Carbs (g)']),
        fat: toNum(r['Fat (g)']),
      })
  }
  for (const r of sheetRows(wb, 'Steps')) {
    const d = toISODate(r.Date)
    if (d) out.steps.set(d, toNum(r.Steps))
  }
  for (const r of sheetRows(wb, 'Weight Trend')) {
    const d = toISODate(r.Date)
    if (d) out.mfTrend.set(d, toNum(r['Trend Weight (kg)']))
  }
  for (const r of sheetRows(wb, 'Expenditure')) {
    const d = toISODate(r.Date)
    if (d) out.mfExpenditure.set(d, toNum(r.Expenditure))
  }
  return out
}

/** Parses the granular food-log CSV. Every cell stays a string. */
export function parseTrackerAppCsv(text: string): CsvRow[] {
  const wb = XLSX.read(text.replace(/^﻿/, ''), { type: 'string', raw: true })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return ws ? XLSX.utils.sheet_to_json<CsvRow>(ws, { raw: false, defval: '' }) : []
}

export interface BuildOptions {
  workbook?: WorkbookData
  foodLogCsv?: CsvRow[]
  sources?: string[]
  /** Disable the isolated-early-weigh-in cutoff. */
  keepEarlyData?: boolean
}

/** Pure: turns parsed export contents into a cleaned, contiguous dataset. */
export function buildDataset({ workbook, foodLogCsv = [], sources = [], keepEarlyData = false }: BuildOptions): ImportedDataset {
  const wbd = workbook ?? parseEmptyWorkbook()
  const activity: ISODate[] = [
    ...wbd.weights.keys(),
    ...[...wbd.macros].filter(([, m]) => m.calories).map(([d]) => d),
    ...foodLogCsv.map((r) => toISODate(r.Date)).filter((d): d is ISODate => !!d),
  ]
  if (!activity.length) throw new Error(t('No food or weight data found in the selected files.'))

  const cutoff = keepEarlyData ? null : detectTrackingStart(activity)
  const sorted = [...activity].sort()
  const start = cutoff ?? sorted[0]
  const end = [...sorted, ...wbd.mfTrend.keys(), ...wbd.mfExpenditure.keys()].reduce((a, b) => (b > a ? b : a))

  let stepsNulled = 0,
    partialDays = 0
  const days: DayLog[] = dateRange(start, end).map((date) => {
    const w = wbd.weights.get(date)
    const m = wbd.macros.get(date)
    const rawSteps = wbd.steps.get(date) ?? null
    const steps = sanitizeSteps(rawSteps)
    if (rawSteps != null && steps == null) stepsNulled++
    const calories = m?.calories || null
    const isPartial = isPartialDay(calories)
    if (isPartial) partialDays++
    return {
      date,
      scaleWeight: w?.scaleWeight ?? null,
      fatPercent: w?.fatPercent ?? null,
      steps: steps == null ? null : Math.trunc(steps),
      calories,
      protein: m?.protein ?? null,
      carbs: m?.carbs ?? null,
      fat: m?.fat ?? null,
      isPartial,
      mfTrendWeight: wbd.mfTrend.get(date) ?? null,
      mfExpenditure: wbd.mfExpenditure.get(date) ?? null,
    }
  })

  const foodLogs: FoodLogEntry[] = []
  const catalog = new Map<string, FoodItem>()
  foodLogCsv.forEach((r, idx) => {
    const date = toISODate(r.Date)
    if (!date || date < start) return
    const foodName = (r['Food Name'] ?? '').trim()
    const grams = toNum(r['Serving Weight (g)'])
    const qty = toNum(r['Serving Qty'])
    const core = Object.fromEntries(Object.entries(CORE_COLUMNS).map(([col, key]) => [key, toNum(r[col])])) as unknown as Required<Nutrients>
    const micros: Record<string, number> = {}
    for (const [col, raw] of Object.entries(r)) {
      if (LOG_META_COLUMNS.has(col) || col in CORE_COLUMNS) continue
      const v = toNum(raw)
      if (v != null) micros[col] = v
    }
    foodLogs.push({
      id: `mf-${idx}`,
      date,
      time: to24h(r.Time),
      foodName,
      servingSize: r['Serving Size'] || null,
      servingQty: qty,
      servingWeightG: grams,
      ...core,
      micros,
    })

    let entry = catalog.get(foodName)
    if (!entry) {
      entry = { id: '', name: foodName, logCount: 0, lastLogged: date }
      catalog.set(foodName, entry)
    }
    entry.logCount++
    // Every unit this food was logged in (latest weight wins), so it can be re-logged the same way.
    const unit = (r['Serving Size'] ?? '').trim()
    if (unit && unit !== 'g' && grams && grams > 0) {
      entry.portions ??= []
      const portions = entry.portions
      const existing = portions.find((p) => p.label === unit)
      if (existing) existing.grams = grams
      else portions.push({ label: unit, grams })
    }
    // Nutrient density from the most recent log with a usable gram weight.
    if (date >= entry.lastLogged || !entry.per100g) {
      entry.lastLogged = date
      // "Serving Weight (g)" is the weight of ONE serving unit; the logged amount is qty × unit weight.
      const totalG = grams ? grams * (qty && qty > 0 ? qty : 1) : null
      if (totalG && totalG > 0) {
        const f = 100 / totalG
        entry.per100g = Object.fromEntries(Object.entries(core).map(([k, v]) => [k, v == null ? null : round2(v * f)])) as unknown as Nutrients
        entry.micros100g = Object.fromEntries(Object.entries(micros).map(([k, v]) => [k, round2(v * f)]))
        entry.defaultServing = { label: r['Serving Size'] || null, qty, grams: Math.round(totalG * 10) / 10 }
      }
      entry.isQuickAdd = foodName.toLowerCase() === 'quick add'
    }
  })

  const foods = [...catalog.values()]
    .sort((a, b) => b.logCount - a.logCount || a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
    .map((f, i) => ({ ...f, id: `mf-food-${i}` }))

  return {
    version: 1,
    meta: {
      generatedAt: new Date().toISOString(),
      sources,
      cutoffDate: cutoff,
      startDate: start,
      endDate: end,
      dayCount: days.length,
      foodLogCount: foodLogs.length,
      foodCount: foods.length,
      stepsNulled,
      partialDays,
    },
    days,
    foodLogs,
    foods,
  }
}

function parseEmptyWorkbook(): WorkbookData {
  return { weights: new Map(), macros: new Map(), steps: new Map(), mfTrend: new Map(), mfExpenditure: new Map() }
}

/**
 * Browser entry point: accepts any mix of TrackerApp `.xlsx` / `.csv` exports and CSV exports of
 * Cronometer, MyFitnessPal and Lose It (translated in lib/trackerImport).
 */
export async function importTrackerAppFiles(files: Iterable<File>): Promise<ImportedDataset> {
  let workbook: WorkbookData | undefined
  const csvRows: CsvRow[] = []
  const sources: string[] = []
  const others: TrackerData[] = []
  for (const file of files) {
    const name = file.name.toLowerCase()
    if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      workbook = parseTrackerAppWorkbook(new Uint8Array(await file.arrayBuffer()))
    } else if (name.endsWith('.csv')) {
      const rows = parseTrackerAppCsv(await file.text())
      if (!rows.length || isTrackerAppCsv(Object.keys(rows[0]))) csvRows.push(...rows)
      else others.push(parseTrackerRows(rows))
    } else continue
    sources.push(file.name)
  }
  if (others.length) {
    workbook ??= parseEmptyWorkbook()
    for (const o of others) {
      mergeIntoWorkbook(workbook, o)
      csvRows.push(...o.foodRows)
    }
  }
  return buildDataset({ workbook, foodLogCsv: csvRows, sources })
}
