import type { Nutrients } from './types'

/** What an amount can be entered by: the amount itself, or how much energy / protein / fat / carbs it should give. */
export type EnterBy = 'amount' | 'calories' | 'protein' | 'fat' | 'carbs'

/**
 * The amount (in units of `portionGrams`) that gives `target` of `key`, from the food's values per 100 g.
 * `target` is in kcal for calories and in grams for the macros. Grams and millilitres are rounded to whole units,
 * other units to one decimal. Returns null when the food has none of that nutrient (any amount would do).
 */
export function amountForTarget(
  per100g: Partial<Nutrients> | undefined,
  key: Exclude<EnterBy, 'amount'>,
  target: number,
  portionGrams: number,
  wholeUnits: boolean,
): number | null {
  const per100 = per100g?.[key]
  if (per100 == null || per100 <= 0 || !(portionGrams > 0) || !Number.isFinite(target) || target < 0) return null
  const qty = ((target / per100) * 100) / portionGrams
  return wholeUnits ? Math.round(qty) : Math.round(qty * 10) / 10
}

/** The value of `key` for `grams` of the food (kcal for calories, grams for the macros), or null without data. */
export function nutrientAtGrams(per100g: Partial<Nutrients> | undefined, key: Exclude<EnterBy, 'amount'>, grams: number): number | null {
  const per100 = per100g?.[key]
  return per100 == null ? null : (per100 * grams) / 100
}
