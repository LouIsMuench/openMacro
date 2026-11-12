import { defaultAmount, GRAMS, portionsFor } from '../foodLog'
import type { FoodItem, Portion } from '../types'
import type { ParseItem, ParseUnit } from './schemas'

/**
 * F1: the foods named in a text are matched on the device against the own catalog (the catalog is never sent).
 * Words are compared lowercased and without accents; a food matches when all words of the name are in the food's
 * name or the other way round. Favourites first, then by how often they were logged.
 */
export type Match = { kind: 'unique'; food: FoodItem } | { kind: 'ambiguous'; candidates: FoodItem[] } | { kind: 'none' }

export const MAX_CANDIDATES = 4

export const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9ß]+/)
    .filter(Boolean)

const covers = (a: string[], b: string[]) => a.length > 0 && a.every((w) => b.includes(w))

/** Catalog foods whose name fits `name`, best first. */
export function findFoods(name: string, foods: FoodItem[]): FoodItem[] {
  const q = words(name)
  if (!q.length) return []
  return foods
    .filter((f) => !f.isQuickAdd)
    .filter((f) => {
      const w = words(f.name)
      return covers(q, w) || covers(w, q)
    })
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.logCount - a.logCount)
}

/**
 * Unique = (exactly one hit, or the first was logged at least three times as often as the second) and the model
 * named no alternatives. Otherwise ambiguous with up to four candidates (hits for the alternatives included).
 */
export function matchItem(item: Pick<ParseItem, 'name' | 'alternatives'>, foods: FoodItem[]): Match {
  const hits = findFoods(item.name, foods)
  const dominant = hits.length === 1 || (hits.length > 1 && hits[0].logCount >= 3 * hits[1].logCount && hits[0].logCount > 0)
  if (hits.length && dominant && !item.alternatives.length) return { kind: 'unique', food: hits[0] }
  const all = [...hits]
  for (const alt of item.alternatives) for (const f of findFoods(alt, foods)) if (!all.some((x) => x.id === f.id)) all.push(f)
  if (!all.length) return { kind: 'none' }
  return { kind: 'ambiguous', candidates: all.slice(0, MAX_CANDIDATES) }
}

/** Unit words of the answer and how foods name such units (English and German). */
const UNIT_WORDS: Record<Exclude<ParseUnit, 'g' | 'ml'>, string[]> = {
  piece: ['piece', 'pieces', 'pc', 'pcs', 'stuck', 'stk', 'unit', 'egg', 'ei'],
  slice: ['slice', 'slices', 'scheibe', 'scheiben'],
  cup: ['cup', 'cups', 'tasse', 'tassen', 'becher', 'glass', 'glas'],
  tbsp: ['tbsp', 'tablespoon', 'el', 'essloffel'],
  tsp: ['tsp', 'teaspoon', 'tl', 'teeloffel'],
  serving: ['serving', 'servings', 'portion', 'portionen'],
}

/**
 * Amount and unit for a matched food: g → grams; ml → the food's ml unit (else grams); piece / slice / cup / tbsp /
 * tsp / serving → the food's unit of that kind; otherwise the food's usual amount × quantity. No quantity → the
 * food's usual amount.
 */
export function resolveAmount(item: Pick<ParseItem, 'quantity' | 'unit'>, food: FoodItem): { amount: number; portion: Portion } {
  const q = item.quantity
  const units = portionsFor(food)
  const round = (n: number) => Math.round(n * 10) / 10
  if (q != null && item.unit === 'g') return { amount: round(q), portion: GRAMS }
  if (q != null && item.unit === 'ml') {
    const ml = units.find((u) => u.label === 'ml')
    return ml ? { amount: round(q), portion: ml } : { amount: round(q), portion: GRAMS }
  }
  if (item.unit && item.unit !== 'g' && item.unit !== 'ml') {
    const names = UNIT_WORDS[item.unit]
    const unit = units.find((u) => u.label !== 'g' && words(u.label).some((w) => names.includes(w)))
    if (unit) return { amount: round(q ?? 1), portion: unit }
  }
  const usual = defaultAmount(food)
  return q == null ? usual : { amount: round(usual.amount * q), portion: usual.portion }
}
