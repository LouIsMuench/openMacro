import type { Nutrients, Portion } from '../types'
import type { LabelHint } from './plausibility'
import type { LabelField, LabelResult } from './schemas'

/** A field of the food editor a label value lands in. */
export type LabelEditorField = 'name' | 'brand' | 'kcal' | 'protein' | 'fat' | 'carbs' | 'units'

/** Which editor field a label field (or a hint about it) is checked in. Values the editor has no field for: none. */
const FIELD: Partial<Record<LabelField, LabelEditorField>> = {
  kcal: 'kcal',
  kj: 'kcal',
  protein: 'protein',
  carbs: 'carbs',
  fat: 'fat',
  name: 'name',
  brand: 'brand',
  servingSize: 'units',
}

/** Editor fields to mark "Check this value": every field the model was unsure about or a hint points at. */
export function labelFlagFields(label: LabelResult, hints: LabelHint[]): LabelEditorField[] {
  const out: LabelEditorField[] = []
  for (const f of [...label.uncertain, ...hints.flatMap((h) => h.fields)]) {
    const field = FIELD[f]
    if (field && !out.includes(field)) out.push(field)
  }
  return out
}

/** The values a label photo gives the food editor. */
export interface LabelValues {
  name?: string
  brand?: string
  barcode?: string
  per100g: Partial<Nutrients>
  portions: Portion[]
  liquid: boolean
  micros100g?: Record<string, number>
}

/**
 * The editor's starting numbers from a label (6.4 step 5–6): nutrition per 100 g, sugar / saturated fat / salt as
 * nutrients, the serving as a unit, "liquid" for values per 100 ml. Pure.
 */
export function labelValues(label: LabelResult, barcode?: string): LabelValues {
  const micros: Record<string, number> = {}
  if (label.sugar != null) micros['Sugars (g)'] = label.sugar
  if (label.saturatedFat != null) micros['Saturated Fat (g)'] = label.saturatedFat
  if (label.salt != null) micros['Sodium (mg)'] = Math.round(label.salt * 400) // salt = sodium × 2.5
  return {
    name: label.name ?? undefined,
    brand: label.brand ?? undefined,
    barcode,
    per100g: {
      calories: label.kcal,
      protein: label.protein,
      carbs: label.carbs,
      fat: label.fat,
      ...(label.fiber != null ? { fiber: label.fiber } : {}),
    },
    portions: label.servingSize ? [{ label: 'serving', grams: label.servingSize.amount }] : [],
    liquid: label.basis === 'per100ml',
    micros100g: Object.keys(micros).length ? micros : undefined,
  }
}
