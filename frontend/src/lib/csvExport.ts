import type { DerivedSeries } from './appState'
import type { FoodLogEntry } from './types'

/**
 * CSV export (spreadsheets, other apps): one file with daily values, one with every food entry.
 * Comma-separated, dot decimals, ISO dates, UTF-8 with BOM so Excel opens umlauts correctly.
 */
const BOM = '﻿'

export function cell(v: string | number | null | undefined): string {
  if (v == null) return ''
  // Text starting like a formula is prefixed with ' so spreadsheets show it instead of running it.
  const s = typeof v === 'number' ? String(Math.round(v * 100) / 100) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const csv = (rows: (string | number | null | undefined)[][]) => `${BOM}${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`

/** Daily values over the tracking grid: logged data plus trend weight and expenditure. */
export function daysCsv(s: Pick<DerivedSeries, 'grid' | 'trendWeight' | 'baseTdee' | 'stepInformedTdee'>): string {
  const head = [
    'date',
    'scale_weight_kg',
    'trend_weight_kg',
    'body_fat_pct',
    'expenditure_kcal',
    'step_informed_expenditure_kcal',
    'calories_kcal',
    'protein_g',
    'fat_g',
    'carbs_g',
    'steps',
    'water_ml',
    'complete',
  ]
  const rows = s.grid.map((d, i) => [
    d.date,
    d.scaleWeight,
    s.trendWeight[i],
    d.fatPercent,
    s.baseTdee[i],
    s.stepInformedTdee[i],
    d.calories,
    d.protein,
    d.fat,
    d.carbs,
    d.steps,
    d.waterMl,
    d.markedIncomplete ? 'no' : d.isPartial && !d.markedComplete ? 'partial' : d.calories != null ? 'yes' : '',
  ])
  return csv([head, ...rows])
}

/** Every logged food entry, oldest first. */
export function foodLogCsv(logs: FoodLogEntry[]): string {
  const head = ['date', 'time', 'food', 'amount', 'unit', 'grams', 'calories_kcal', 'protein_g', 'fat_g', 'carbs_g', 'fiber_g', 'alcohol_g']
  const rows = [...logs]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
    .map((l) => [
      l.date,
      l.time,
      l.foodName,
      l.servingQty,
      l.servingSize,
      l.servingQty != null && l.servingWeightG != null ? l.servingQty * l.servingWeightG : null,
      l.calories,
      l.protein,
      l.fat,
      l.carbs,
      l.fiber,
      l.alcohol,
    ])
  return csv([head, ...rows])
}
