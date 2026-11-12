import type { FoodItem, ISODate } from '../types'
import { findFoods, words } from './match'
import type { Per100Estimate, SuggestPart } from './schemas'

/**
 * F3 foods that are not in the sent list (R42). Order is fixed: own catalog → Open Food Facts (best hit, the next
 * ones selectable) → the model's estimate per 100 g, which is always marked "Estimated – check this value" and
 * stored only when the user adds it. Pure; the Open Food Facts search itself is done by the caller.
 */
export type NewFoodSource = 'catalog' | 'off' | 'estimate'
export interface ResolvedFood {
  source: NewFoodSource
  food: FoodItem
  /** Further Open Food Facts hits the user can pick instead (source 'off' only). */
  alternatives: FoodItem[]
}

/** Open Food Facts hits offered besides the best one. */
export const MAX_OFF_ALTERNATIVES = 3
/** Open Food Facts searches for one answer (rate limit: about ten a minute). */
export const MAX_NEW_LOOKUPS = 6

/** Key of a new food in a list of parts: the same name always gives the same key. */
export const newFoodKey = (name: string) => `new:${words(name).join(' ')}`

export interface NewFoodRef {
  key: string
  name: string
  estimate: Per100Estimate | null
}

/** The distinct new foods named in these parts (first estimate wins), at most `MAX_NEW_LOOKUPS`. */
export function collectNewFoods(parts: readonly SuggestPart[]): NewFoodRef[] {
  const out = new Map<string, NewFoodRef>()
  for (const p of parts) {
    if (p.id || !p.name) continue
    const key = newFoodKey(p.name)
    const known = out.get(key)
    if (known) {
      if (!known.estimate && p.estimate) known.estimate = p.estimate
    } else if (out.size < MAX_NEW_LOOKUPS) out.set(key, { key, name: p.name, estimate: p.estimate ?? null })
  }
  return [...out.values()]
}

/** The own catalog's answer for a name, before anything is searched online. */
export const catalogFood = (name: string, foods: FoodItem[]): FoodItem | undefined => findFoods(name, foods).find((f) => f.per100g)

/** A food made from an estimate: not in the catalog yet (saved only when the user adds it). */
export function estimatedFood(name: string, e: Per100Estimate, today: ISODate, id: string): FoodItem {
  return {
    id,
    name,
    logCount: 0,
    lastLogged: today,
    source: 'custom',
    estimated: true,
    per100g: { calories: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat },
  }
}

/**
 * Catalog first; then the best Open Food Facts hit (`offHits`, null = not searched / not reachable); then the
 * estimate. null = nothing to show for this name (its parts are left out).
 */
export function resolveNewFood(ref: NewFoodRef, foods: FoodItem[], offHits: FoodItem[] | null, today: ISODate, makeId: () => string): ResolvedFood | null {
  const own = catalogFood(ref.name, foods)
  if (own) return { source: 'catalog', food: own, alternatives: [] }
  const hits = (offHits ?? []).filter((f) => f.per100g && f.per100g.calories != null)
  if (hits.length) return { source: 'off', food: hits[0], alternatives: hits.slice(1, 1 + MAX_OFF_ALTERNATIVES) }
  if (ref.estimate) return { source: 'estimate', food: estimatedFood(ref.name, ref.estimate, today, makeId()), alternatives: [] }
  return null
}

/** The user picked another Open Food Facts hit: it becomes the food, the previous one an alternative. */
export function pickAlternative(r: ResolvedFood, food: FoodItem): ResolvedFood {
  if (r.source !== 'off') return r
  return { ...r, food, alternatives: [r.food, ...r.alternatives.filter((f) => f.id !== food.id)].slice(0, MAX_OFF_ALTERNATIVES) }
}
