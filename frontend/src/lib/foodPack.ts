import type { FoodItem } from './types'

/**
 * A handful of foods and recipes as a file, to send to someone else or to another device: the catalog entries
 * as they are, nothing about days, logs or settings. Ids are kept, so importing the same pack twice updates
 * the same foods instead of doubling them, and a recipe still finds its ingredients.
 */
export interface FoodPack {
  kind: 'openmacro-foods'
  version: 1
  foods: FoodItem[]
}

export const FOOD_PACK_KIND = 'openmacro-foods'

/**
 * The chosen foods plus the ingredients of any recipe among them (one level: an ingredient that is itself a
 * recipe brings its own ingredients too), so the pack stands on its own at the other end.
 */
export function packFoods(catalog: FoodItem[], chosen: FoodItem[]): FoodPack {
  const byId = new Map(catalog.map((f) => [f.id, f]))
  const out = new Map<string, FoodItem>()
  const take = (f: FoodItem) => {
    if (out.has(f.id)) return
    out.set(f.id, f)
    for (const i of f.ingredients ?? []) {
      const dep = byId.get(i.foodId)
      if (dep) take(dep)
    }
  }
  for (const f of chosen) take(f)
  return { kind: FOOD_PACK_KIND, version: 1, foods: [...out.values()] }
}

/** One catalog entry as a pack may carry it: enough to log it and to show it in the catalog. */
function isFood(x: unknown): x is FoodItem {
  const f = x as Partial<FoodItem> | null
  if (!f || typeof f !== 'object') return false
  if (typeof f.id !== 'string' || !f.id || typeof f.name !== 'string' || !f.name.trim()) return false
  if (f.per100g != null && typeof f.per100g.calories !== 'number') return false
  if (f.ingredients != null && !Array.isArray(f.ingredients)) return false
  return true
}

/**
 * The foods of a pack file, or null when it is not one. Entries without the fields the catalog needs are
 * dropped rather than failing the whole file; `logCount` and `lastLogged` start fresh on this device, so a
 * shared food does not claim someone else's history.
 */
export function parseFoodPack(x: unknown, today: string): FoodItem[] | null {
  const p = x as Partial<FoodPack> | null
  if (!p || typeof p !== 'object' || p.kind !== FOOD_PACK_KIND || !Array.isArray(p.foods)) return null
  return p.foods.filter(isFood).map((f) => ({ ...f, logCount: 0, lastLogged: today, favorite: false }))
}
