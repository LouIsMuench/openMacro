import { foodAtGrams, sumNutrients } from '../foodLog'
import { dayAfter } from '../progress'
import type { FoodItem } from '../types'
import { newFoodKey } from './newFoods'
import type { SuggestPart } from './schemas'

type Totals = Record<'calories' | 'protein' | 'fat' | 'carbs', number>
export interface ScoredPart {
  food: FoodItem
  grams: number
  nutrients: Totals
  /** Key of a new food (not in the sent list); undefined for a catalog food that was sent. */
  newKey?: string
}

/**
 * F3: every number shown for a suggestion comes from here, never from the model's text: each part's nutrition at
 * its grams, the sum, and the day afterwards. A part is a catalog food (`id`) or a new food, which is looked up in
 * `resolved` (key = `newFoodKey(name)`: Open Food Facts hit, own catalog or estimate). Parts whose food is not
 * known are left out.
 */
export function scoreSuggestion(
  parts: SuggestPart[],
  foods: FoodItem[],
  eaten: Totals,
  targets: { kcal: number; proteinG: number; fatG: number; carbsG: number },
  resolved: ReadonlyMap<string, FoodItem> = new Map(),
): { parts: ScoredPart[]; sum: Totals; after: ReturnType<typeof dayAfter> } {
  const scored: ScoredPart[] = parts.flatMap((p) => {
    const newKey = p.id ? undefined : newFoodKey(p.name ?? '')
    const food = p.id ? foods.find((f) => f.id === p.id) : resolved.get(newKey!)
    if (!food) return []
    const c = foodAtGrams(food, p.grams).core
    return [{ food, grams: p.grams, newKey, nutrients: { calories: c.calories ?? 0, protein: c.protein ?? 0, fat: c.fat ?? 0, carbs: c.carbs ?? 0 } }]
  })
  const s = sumNutrients(scored.map((p) => p.nutrients))
  const sum = { calories: s.calories, protein: s.protein, fat: s.fat, carbs: s.carbs }
  return { parts: scored, sum, after: dayAfter(eaten, sum, targets) }
}
