import { sumNutrients } from './foodLog'
import type { CsvRow, WorkbookData } from './importer'
import { toISODate, toNum } from './importer'
import type { ISODate } from './types'
import { lbToKg, MAX_KG, MIN_KG } from './units'

/**
 * Imports from other trackers (Cronometer, MyFitnessPal, Lose It, or any similar CSV) by translating their
 * exports into the shapes the spreadsheet importer already understands: food rows with the workbook column
 * names, plus weigh-ins and daily totals. Preview, merge and undo then work exactly as for spreadsheet exports.
 *
 * Columns are matched loosely by name, so small format changes in those apps don't break the import:
 * - Cronometer: servings.csv (Day, Group, Food Name, Amount, Energy (kcal) …), dailysummary.csv, biometrics.csv
 * - MyFitnessPal: Nutrition-Summary (Date, Meal, Calories, Carbohydrates (g) …), Measurement-Summary (Date, Weight)
 * - Lose It: food log (Date, Name, Type, Quantity, Units, Calories …) and weights (Date, Weight)
 */
export type TrackerFormat = 'workbook' | 'cronometer' | 'myfitnesspal' | 'loseit' | 'other'

const MEAL_TIMES: [RegExp, string][] = [
  [/breakfast|frühstück/i, '08:00'],
  [/lunch|mittag/i, '12:00'],
  [/dinner|abend/i, '18:00'],
  [/snack/i, '15:00'],
]

const norm = (h: string) => h.trim().toLowerCase().replace(/\s+/g, ' ')
function col(headers: string[], ...patterns: RegExp[]): string | null {
  for (const p of patterns) {
    const h = headers.find((x) => p.test(norm(x)))
    if (h) return h
  }
  return null
}

export function isWorkbookFoodCsv(headers: string[]): boolean {
  return headers.includes('Food Name') && headers.includes('Serving Weight (g)')
}

export function detectFormat(headers: string[]): TrackerFormat {
  const h = headers.map(norm)
  if (isWorkbookFoodCsv(headers)) return 'workbook'
  if (h.includes('energy (kcal)') || (h.includes('metric') && h.includes('amount'))) return 'cronometer'
  if (h.includes('meal') && h.some((x) => x.startsWith('carbohydrates'))) return 'myfitnesspal'
  if (h.includes('name') && (h.includes('type') || h.includes('units'))) return 'loseit'
  return 'other'
}

export interface TrackerData {
  format: TrackerFormat
  weights: Map<ISODate, number>
  /** Daily totals from a summary file (MyFitnessPal meals are summed per day too). */
  totals: Map<ISODate, { calories: number; protein: number; carbs: number; fat: number }>
  /** Food rows with the workbook column names. */
  foodRows: CsvRow[]
}

/** Translates one CSV (already split into rows) from another tracker. */
export function parseTrackerRows(rows: CsvRow[]): TrackerData {
  const headers = rows.length ? Object.keys(rows[0]) : []
  const format = detectFormat(headers)
  const out: TrackerData = { format, weights: new Map(), totals: new Map(), foodRows: [] }
  const cDate = col(headers, /^(date|day)$/, /date/)
  if (!cDate) return out
  const cName = col(headers, /^(food name|name|food|description)$/)
  const cMeal = col(headers, /^(meal|group|type|category)$/)
  const cAmount = col(headers, /^(amount|quantity|serving qty|servings)$/)
  const cUnit = col(headers, /^(units?|serving size|serving)$/)
  const cKcal = col(headers, /^energy \(kcal\)$/, /^calories( \(kcal\))?$/, /^kcal$/)
  const cProtein = col(headers, /^protein( \(g\))?$/)
  const cCarbs = col(headers, /^carbohydrates( \(g\))?$/, /^carbs( \(g\))?$/, /^total carbs?( \(g\))?$/)
  const cFat = col(headers, /^fat( \(g\))?$/, /^total fat( \(g\))?$/)
  const cFiber = col(headers, /^(fiber|fibre)( \(g\))?$/, /^dietary fiber( \(g\))?$/)
  const cWeight = col(headers, /^weight( \((kg|lbs?)\))?$/, /^body weight/)
  const cMetric = col(headers, /^metric$/)
  const cMetricAmount = col(headers, /^amount$/)
  const cMetricUnit = col(headers, /^unit$/)

  // Weigh-ins: a Weight column, or Cronometer's Metric/Amount/Unit rows.
  const weightInLbs = (header: string | null, unitCell?: string) => /lb/i.test(unitCell ?? '') || (!unitCell && !!header && /lb/i.test(header))
  for (const r of rows) {
    const date = toISODate(r[cDate])
    if (!date) continue
    let kg: number | null = null
    if (cMetric && /weight/i.test(r[cMetric] ?? '') && cMetricAmount) {
      const v = toNum(r[cMetricAmount])
      if (v != null) kg = weightInLbs(null, cMetricUnit ? r[cMetricUnit] : undefined) ? lbToKg(v) : v
    } else if (cWeight && !cKcal) {
      const v = toNum(r[cWeight])
      if (v != null) kg = weightInLbs(cWeight) ? lbToKg(v) : v
    }
    if (kg != null && kg > MIN_KG && kg < MAX_KG && !out.weights.has(date)) out.weights.set(date, Math.round(kg * 100) / 100)
  }
  // Weight files without a unit: values that only make sense in pounds are converted.
  if (cWeight && !cKcal && !/kg|lb/i.test(cWeight)) {
    const vals = [...out.weights.values()].sort((a, b) => a - b)
    const median = vals[Math.floor(vals.length / 2)]
    if (median > 160) for (const [d, v] of out.weights) out.weights.set(d, Math.round(lbToKg(v) * 100) / 100)
  }

  if (!cKcal) return out
  for (const r of rows) {
    const date = toISODate(r[cDate])
    if (!date) continue
    const kcal = toNum(r[cKcal])
    const p = cProtein ? toNum(r[cProtein]) : null
    const c = cCarbs ? toNum(r[cCarbs]) : null
    const f = cFat ? toNum(r[cFat]) : null
    if (kcal == null && p == null && c == null && f == null) continue
    const name = cName ? (r[cName] ?? '').trim() : ''
    const meal = cMeal ? (r[cMeal] ?? '').trim() : ''
    if (!name && !meal) {
      // A daily summary row (Cronometer dailysummary.csv).
      out.totals.set(date, { calories: kcal ?? 0, protein: p ?? 0, carbs: c ?? 0, fat: f ?? 0 })
      continue
    }
    // Cronometer writes amount and unit in one cell ("80.00 g").
    const combined = !cUnit && cAmount ? /^\s*([\d.]+)\s*([^\d\s].*)$/.exec(r[cAmount] ?? '') : null
    const unit = combined ? combined[2].trim() : cUnit ? (r[cUnit] ?? '').trim() : ''
    const amount = combined ? toNum(combined[1]) : cAmount ? toNum(r[cAmount]) : null
    const grams = /^(g|grams?|gramm)$/i.test(unit) ? 1 : /^ml$/i.test(unit) ? 1 : null
    out.foodRows.push({
      Date: date,
      Time: MEAL_TIMES.find(([re]) => re.test(meal))?.[1] ?? '',
      'Food Name': name || meal,
      'Serving Size': unit,
      'Serving Qty': amount != null ? String(amount) : '',
      'Serving Weight (g)': grams != null ? String(grams) : '',
      'Calories (kcal)': kcal != null ? String(kcal) : '',
      'Protein (g)': p != null ? String(p) : '',
      'Carbs (g)': c != null ? String(c) : '',
      'Fat (g)': f != null ? String(f) : '',
      'Fiber (g)': cFiber && toNum(r[cFiber]) != null ? String(toNum(r[cFiber])) : '',
    })
  }
  return out
}

/** Adds translated tracker data to the workbook shape; day totals come from the food rows when no summary exists. */
export function mergeIntoWorkbook(wb: WorkbookData, data: TrackerData): void {
  for (const [d, kg] of data.weights) if (!wb.weights.has(d)) wb.weights.set(d, { scaleWeight: kg, fatPercent: null })
  for (const [d, t] of data.totals) wb.macros.set(d, t)
  const rowsByDate = new Map<ISODate, CsvRow[]>()
  for (const r of data.foodRows) {
    const list = rowsByDate.get(r.Date)
    if (list) list.push(r)
    else rowsByDate.set(r.Date, [r])
  }
  for (const [d, rows] of rowsByDate) {
    if (data.totals.has(d)) continue
    wb.macros.set(
      d,
      sumNutrients(
        rows.map((r) => ({ calories: toNum(r['Calories (kcal)']), protein: toNum(r['Protein (g)']), carbs: toNum(r['Carbs (g)']), fat: toNum(r['Fat (g)']) })),
      ),
    )
  }
}
