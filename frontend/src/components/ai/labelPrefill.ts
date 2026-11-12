import { t } from '../../i18n'
import { checkLabel, type LabelHint } from '../../lib/ai/plausibility'
import type { LabelField, LabelResult } from '../../lib/ai/schemas'
import type { FoodField, FoodPrefill } from '../../store/useUI'

/** Which editor field a label field (or a hint about it) is checked in. Values the editor has no field for: none. */
const FIELD: Partial<Record<LabelField, FoodField>> = {
  kcal: 'kcal',
  kj: 'kcal',
  protein: 'protein',
  carbs: 'carbs',
  fat: 'fat',
  name: 'name',
  brand: 'brand',
  servingSize: 'units',
}

function hintText(h: LabelHint): string {
  switch (h.kind) {
    case 'energy':
      return t('Energy does not match the macros ({a} vs. {b} kcal).', { a: h.label, b: h.macros })
    case 'over100':
      return t('A value is above 100 g per 100 g.')
    case 'sum':
      return t('Protein, carbs and fat add up to more than 100 g.')
    case 'kcal900':
      return t('More than 900 kcal per 100 g.')
    case 'negative':
      return t('A value is below zero.')
  }
}

/**
 * The editor's starting values from a label photo (6.4 step 5–6): nutrition per 100 g, sugar / saturated fat /
 * salt as nutrients, the serving as a unit, "liquid" for values per 100 ml, and "Check this value" on every field
 * the model was unsure about or a plausibility hint points at.
 */
export function labelToPrefill(label: LabelResult, barcode?: string): FoodPrefill {
  const hints = checkLabel(label)
  const flags: FoodPrefill['flags'] = {}
  for (const f of [...label.uncertain, ...hints.flatMap((h) => h.fields)]) {
    const field = FIELD[f]
    if (field) flags[field] = t('Check this value')
  }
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
    fromPhoto: true,
    hints: hints.map(hintText),
    flags,
  }
}
