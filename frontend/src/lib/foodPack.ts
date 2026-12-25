import { normName } from './text'
import type { FoodItem, Nutrients, Portion } from './types'

/**
 * A handful of foods and recipes as a file, to send to someone else or to another device: the catalog entries
 * themselves, nothing about days, logs or settings. Ids are kept, so importing the same pack twice adds nothing
 * the second time, and a recipe still finds its ingredients.
 */
export interface FoodPack {
  kind: 'openmacro-foods'
  version: 1
  foods: FoodItem[]
}

export const FOOD_PACK_KIND = 'openmacro-foods'

/** What the sender's own use of a food says about it: never part of a pack. */
const withoutHistory = (f: FoodItem, today: string): FoodItem => {
  const { favorite: _f, ...rest } = f
  return { ...rest, logCount: 0, lastLogged: today }
}

/**
 * The chosen foods plus the ingredients of any recipe among them (an ingredient that is itself a recipe brings
 * its own), so the pack stands on its own at the other end.
 */
export function packFoods(catalog: FoodItem[], chosen: FoodItem[], today = '1970-01-01'): FoodPack {
  const byId = new Map(catalog.map((f) => [f.id, f]))
  const out = new Map<string, FoodItem>()
  const take = (f: FoodItem) => {
    if (out.has(f.id)) return
    out.set(f.id, withoutHistory(f, today))
    for (const i of f.ingredients ?? []) {
      const dep = byId.get(i.foodId)
      if (dep) take(dep)
    }
  }
  for (const f of chosen) take(f)
  return { kind: FOOD_PACK_KIND, version: 1, foods: [...out.values()] }
}

// ---------------------------------------------------------------- reading a file

const str = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
/** A number a catalog entry may carry: finite, not negative, and not absurd. */
const num = (v: unknown, max = 1e6): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined)

/** Nutrition per 100 g; null when the calories are missing, since everything downstream counts on them. */
function cleanNutrients(x: unknown): Nutrients | null {
  if (!x || typeof x !== 'object') return null
  const n = x as Record<string, unknown>
  const calories = num(n.calories, 1000)
  if (calories == null) return null
  return {
    calories,
    protein: num(n.protein, 100) ?? 0,
    carbs: num(n.carbs, 100) ?? 0,
    fat: num(n.fat, 100) ?? 0,
    ...(num(n.fiber, 100) != null ? { fiber: num(n.fiber, 100) } : {}),
    ...(num(n.alcohol, 100) != null ? { alcohol: num(n.alcohol, 100) } : {}),
  }
}

/** Only finite, positive amounts; keys are kept as they are (the nutrient catalogue knows them). */
function cleanMicros(x: unknown): Record<string, number> | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    const n = num(v, 1e5)
    if (n != null && k.length <= 80) out[k] = n
  }
  return Object.keys(out).length ? out : undefined
}

function cleanPortions(x: unknown): Portion[] | undefined {
  if (!Array.isArray(x)) return undefined
  const out: Portion[] = []
  for (const p of x.slice(0, 20)) {
    const label = str((p as Portion)?.label, 40)
    const grams = num((p as Portion)?.grams, 1e4)
    if (label && grams != null && grams > 0) out.push({ label, grams })
  }
  return out.length ? out : undefined
}

function cleanIngredients(x: unknown): FoodItem['ingredients'] {
  if (!Array.isArray(x)) return undefined
  const out: NonNullable<FoodItem['ingredients']> = []
  for (const i of x.slice(0, 100)) {
    const o = i as Record<string, unknown>
    const foodId = str(o?.foodId, 64)
    const name = str(o?.name, 200)
    const grams = num(o?.grams, 1e5)
    if (foodId && name && grams != null)
      out.push({ foodId, name, grams, ...(num(o.qty, 1e4) != null && str(o.unit, 40) ? { qty: num(o.qty, 1e4), unit: str(o.unit, 40) } : {}) })
  }
  return out.length ? out : undefined
}

/**
 * One catalog entry as a pack may carry it. Built field by field rather than spread: a pack is a file from
 * somewhere else, so nothing goes into the catalog that was not checked here.
 */
function cleanFood(x: unknown, today: string): FoodItem | null {
  if (!x || typeof x !== 'object') return null
  const f = x as Record<string, unknown>
  const id = str(f.id, 64)
  const name = str(f.name, 200)
  const per100g = cleanNutrients(f.per100g)
  if (!id || !name || !per100g) return null
  const source = f.source === 'recipe' || f.source === 'custom' || f.source === 'openfoodfacts' || f.source === 'imported' ? f.source : 'custom'
  const servingGrams = num((f.defaultServing as { grams?: unknown })?.grams, 1e4)
  return {
    id,
    name,
    logCount: 0,
    lastLogged: today,
    source,
    per100g,
    ...(str(f.brand, 100) ? { brand: str(f.brand, 100) } : {}),
    ...(str(f.barcode, 32) ? { barcode: str(f.barcode, 32) } : {}),
    ...(cleanMicros(f.micros100g) ? { micros100g: cleanMicros(f.micros100g) } : {}),
    ...(servingGrams != null && servingGrams > 0
      ? {
          defaultServing: {
            label: str((f.defaultServing as { label?: unknown }).label, 40) ?? null,
            qty: num((f.defaultServing as { qty?: unknown }).qty, 1e4) ?? null,
            grams: servingGrams,
          },
        }
      : {}),
    ...(cleanPortions(f.portions) ? { portions: cleanPortions(f.portions) } : {}),
    ...(cleanPortions(f.userPortions) ? { userPortions: cleanPortions(f.userPortions) } : {}),
    ...(cleanIngredients(f.ingredients) ? { ingredients: cleanIngredients(f.ingredients) } : {}),
    ...(num(f.recipeServings, 500) ? { recipeServings: num(f.recipeServings, 500) } : {}),
    ...(num(f.recipeWeightG, 1e5) ? { recipeWeightG: num(f.recipeWeightG, 1e5) } : {}),
    ...(Array.isArray(f.recipeSteps)
      ? {
          recipeSteps: f.recipeSteps
            .filter((s): s is string => typeof s === 'string')
            .slice(0, 50)
            .map((s) => s.slice(0, 500)),
        }
      : {}),
    ...(f.estimated === true ? { estimated: true as const } : {}),
  }
}

/**
 * The foods of a pack file, or null when it is not one. An entry that does not carry what the catalog needs is
 * dropped rather than failing the whole file; usage history and favourite marks start fresh on this device.
 */
export function parseFoodPack(x: unknown, today: string): FoodItem[] | null {
  const p = x as Partial<FoodPack> | null
  if (!p || typeof p !== 'object' || p.kind !== FOOD_PACK_KIND || !Array.isArray(p.foods)) return null
  return p.foods
    .slice(0, 5000)
    .map((f) => cleanFood(f, today))
    .filter((f): f is FoodItem => f != null)
}

/** Start of the ids a spreadsheet import gives its foods; the number behind it is only a rank in that file. */
export const IMPORT_ID_PREFIX = 'imp-food-'

/**
 * The foods of a pack that this catalog does not have yet (by id, then by barcode, imported ones by name). Your own
 * entries always win: a file from someone else never changes values you may have corrected. A recipe that used the sender's copy of a
 * product you have under another id points to yours.
 */
export function newFromPack(catalog: FoodItem[], pack: FoodItem[]): FoodItem[] {
  const ids = new Set(catalog.map((f) => f.id))
  const byBarcode = new Map(catalog.flatMap((f) => (f.barcode ? [[f.barcode, f.id] as const] : [])))
  const byName = new Map(catalog.filter((f) => !f.isQuickAdd).map((f) => [normName(f.name), f.id] as const))
  /** Pack id → id here, where they differ. */
  const mine = new Map<string, string>()
  const fresh: FoodItem[] = []
  for (const f of pack) {
    // Spreadsheet imports number their foods, so the same id means another food on another device: the name decides.
    const numbered = f.id.startsWith(IMPORT_ID_PREFIX)
    if (!numbered && ids.has(f.id)) continue
    const known = (f.barcode ? byBarcode.get(f.barcode) : undefined) ?? (numbered ? byName.get(normName(f.name)) : undefined)
    if (known) {
      mine.set(f.id, known)
      continue
    }
    let id = f.id
    for (let n = 2; ids.has(id); n++) id = `${f.id}-p${n}`
    if (id !== f.id) mine.set(f.id, id)
    ids.add(id)
    if (f.barcode) byBarcode.set(f.barcode, id)
    fresh.push({ ...f, id })
  }
  return fresh.map((f) => (f.ingredients ? { ...f, ingredients: f.ingredients.map((i) => ({ ...i, foodId: mine.get(i.foodId) ?? i.foodId })) } : f))
}
