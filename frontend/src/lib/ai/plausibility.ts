import type { LabelNumberField, LabelResult } from './schemas'

/**
 * F2: checks of values read from a label photo (per 100 g / 100 ml). The app shows each hint and marks the
 * fields it points at with "Check this value"; nothing is changed automatically.
 */
export type LabelHint =
  | { kind: 'energy'; fields: LabelNumberField[]; label: number; macros: number }
  | { kind: 'over100'; fields: LabelNumberField[] }
  | { kind: 'sum'; fields: LabelNumberField[] }
  | { kind: 'kcal900'; fields: LabelNumberField[] }
  | { kind: 'negative'; fields: LabelNumberField[] }

const GRAM_FIELDS: LabelNumberField[] = ['protein', 'carbs', 'sugar', 'fat', 'saturatedFat', 'fiber', 'salt']

export function checkLabel(v: Pick<LabelResult, LabelNumberField>): LabelHint[] {
  const hints: LabelHint[] = []
  const negative = (Object.keys(v) as LabelNumberField[]).filter((f) => (v[f] ?? 0) < 0)
  if (negative.length) hints.push({ kind: 'negative', fields: negative })

  const p = v.protein ?? 0
  const c = v.carbs ?? 0
  const f = v.fat ?? 0
  if (v.kcal != null && v.kcal > 0 && (v.protein != null || v.carbs != null || v.fat != null)) {
    const macros = Math.round(4 * p + 4 * c + 9 * f)
    if (Math.abs(v.kcal - macros) > 0.15 * v.kcal)
      hints.push({ kind: 'energy', fields: ['kcal', 'protein', 'carbs', 'fat'], label: Math.round(v.kcal), macros })
  }
  const over = GRAM_FIELDS.filter((k) => (v[k] ?? 0) > 100)
  if (over.length) hints.push({ kind: 'over100', fields: over })
  if (p + c + f > 100) hints.push({ kind: 'sum', fields: ['protein', 'carbs', 'fat'] })
  if ((v.kcal ?? 0) > 900) hints.push({ kind: 'kcal900', fields: ['kcal'] })
  return hints
}

/**
 * "What fits?" (R42): an estimate per 100 g from the model is kept only if it passes the same checks as a label
 * (finite, not negative, ≤ 100 g per 100 g, ≤ 900 kcal, energy within 15 % of 4·P + 4·C + 9·F) and a food with
 * no energy has no real macros either.
 */
export function plausibleEstimate(e: { kcal: number; protein: number; fat: number; carbs: number }): boolean {
  if (![e.kcal, e.protein, e.fat, e.carbs].every((v) => Number.isFinite(v) && v >= 0)) return false
  if (e.kcal === 0 && 4 * e.protein + 4 * e.carbs + 9 * e.fat > 20) return false
  return (
    checkLabel({ kcal: e.kcal, kj: null, protein: e.protein, carbs: e.carbs, sugar: null, fat: e.fat, saturatedFat: null, fiber: null, salt: null }).length ===
    0
  )
}
