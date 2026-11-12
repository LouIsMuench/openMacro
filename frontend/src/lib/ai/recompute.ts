import { foodAtGrams, sumNutrients } from '../foodLog'
import { dayAfter } from '../progress'
import type { FoodItem } from '../types'
import type { SuggestPart } from './schemas'

type Totals = Record<'calories' | 'protein' | 'fat' | 'carbs', number>
export interface ScoredPart {
  food: FoodItem
  grams: number
  nutrients: Totals
}

/**
 * F3: every number shown for a suggestion comes from here, never from the model's text: each part's nutrition at
 * its grams, the sum, and the day afterwards. Parts whose food is no longer in the catalog are left out.
 */
export function scoreSuggestion(
  parts: SuggestPart[],
  foods: FoodItem[],
  eaten: Totals,
  targets: { kcal: number; proteinG: number; fatG: number; carbsG: number },
): { parts: ScoredPart[]; sum: Totals; after: ReturnType<typeof dayAfter> } {
  const scored: ScoredPart[] = parts.flatMap((p) => {
    const food = foods.find((f) => f.id === p.id)
    if (!food) return []
    const c = foodAtGrams(food, p.grams).core
    return [{ food, grams: p.grams, nutrients: { calories: c.calories ?? 0, protein: c.protein ?? 0, fat: c.fat ?? 0, carbs: c.carbs ?? 0 } }]
  })
  const s = sumNutrients(scored.map((p) => p.nutrients))
  const sum = { calories: s.calories, protein: s.protein, fat: s.fat, carbs: s.carbs }
  return { parts: scored, sum, after: dayAfter(eaten, sum, targets) }
}
