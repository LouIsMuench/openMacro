import { addDays } from '../dates'
import { defaultAmount } from '../foodLog'
import type { FoodItem, FoodLogEntry, ISODate, SavedMeal } from '../types'

/** One food sent for "What fits?" (F3): name, nutrition per 100 g and the usual amount — nothing else. */
export interface Candidate {
  id: string
  name: string
  per100g: { kcal: number; p: number; f: number; c: number }
  usual: { qty: number; unit: string; grams: number }
}

export const MAX_CANDIDATES_SENT = 40
const r1 = (v: number | null | undefined) => Math.round((v ?? 0) * 10) / 10

/**
 * The foods the model may choose from (6.2, R36): own catalog without quick entries, with nutrition. Score =
 * logCount (capped at 50) + 20 for a favourite + 20 when logged in the last 28 days + 10 when part of a saved
 * meal; the best `limit`, sorted by name (the score order would tell the provider how often each food is eaten).
 * Saved meals are not sent themselves.
 */
export function buildCandidates(foods: FoodItem[], meals: SavedMeal[], logs: FoodLogEntry[], today: ISODate, limit = MAX_CANDIDATES_SENT): Candidate[] {
  const since = addDays(today, -27)
  const recent = new Set(logs.filter((l) => l.foodId && l.date >= since && l.date <= today).map((l) => l.foodId))
  const inMeal = new Set(meals.flatMap((m) => m.items.map((i) => i.foodId)))
  return foods
    .filter((f) => !f.isQuickAdd && f.per100g && f.per100g.calories != null)
    .map((f) => ({
      f,
      score: Math.min(50, f.logCount) + (f.favorite ? 20 : 0) + (recent.has(f.id) ? 20 : 0) + (inMeal.has(f.id) ? 10 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.f.name.localeCompare(b.f.name))
    .slice(0, limit)
    .sort((a, b) => a.f.name.localeCompare(b.f.name))
    .map(({ f }) => {
      const { amount, portion } = defaultAmount(f)
      return {
        id: f.id,
        name: f.name.slice(0, 80),
        per100g: { kcal: r1(f.per100g!.calories), p: r1(f.per100g!.protein), f: r1(f.per100g!.fat), c: r1(f.per100g!.carbs) },
        usual: { qty: r1(amount), unit: portion.label, grams: r1(amount * portion.grams) },
      }
    })
}
