import type { AppData } from './appState'
import { findFoodFor, foodMatcher, GRAMS, nutrientsForGrams, portionsFor, sumNutrients, type MacroTotals } from './foodLog'
import { normName } from './text'
import type { FoodItem, FoodLogEntry, ISODate, MealItem, Portion, SavedMeal } from './types'

/** A food with its chosen amount, as on the plate. */
export interface MealPart {
  food: FoodItem
  qty: number
  portion: Portion
}

/** Builds a saved meal from plate items (amounts ≤ 0 are left out). */
export function mealFromParts(id: string, name: string, parts: MealPart[]): SavedMeal {
  return {
    id,
    name: name.trim(),
    items: parts
      .filter((p) => p.qty > 0 && p.portion.grams > 0)
      .map((p) => ({ foodId: p.food.id, name: p.food.name, qty: p.qty, unit: p.portion.label, unitGrams: p.portion.grams })),
    logCount: 0,
    lastLogged: null,
  }
}

/**
 * Builds a meal from logged entries (e.g. one hour of the timeline). Entries are matched to the catalog
 * by `foodId`, then by name; quick adds and unknown foods are reported in `skipped`.
 */
export function mealFromEntries(id: string, name: string, entries: FoodLogEntry[], catalog: FoodItem[]): { meal: SavedMeal; skipped: string[] } {
  const parts: MealPart[] = []
  const skipped: string[] = []
  for (const e of entries) {
    const food = findFoodFor(e, catalog)
    const unitGrams = e.servingWeightG ?? 1
    const qty = e.servingQty ?? (e.servingWeightG == null ? null : 1)
    if (!food?.per100g || food.isQuickAdd || qty == null) {
      skipped.push(e.foodName)
      continue
    }
    parts.push({ food, qty, portion: { label: e.servingSize ?? 'g', grams: unitGrams } })
  }
  return { meal: mealFromParts(id, name, parts), skipped }
}

/** The unit an item was saved with, preferring the food's current definition of that unit. */
function itemPortion(item: MealItem, food: FoodItem): Portion {
  if (item.unit === 'g') return GRAMS
  return portionsFor(food).find((p) => p.label === item.unit) ?? { label: item.unit, grams: item.unitGrams }
}

/** Resolves a meal against the catalog: the parts to put on the plate, plus names of deleted foods. */
export function mealToParts(meal: SavedMeal, catalog: FoodItem[]): { parts: MealPart[]; missing: string[] } {
  const parts: MealPart[] = []
  const missing: string[] = []
  for (const item of meal.items) {
    const food = catalog.find((f) => f.id === item.foodId)
    if (food?.per100g) parts.push({ food, qty: item.qty, portion: itemPortion(item, food) })
    else missing.push(item.name)
  }
  return { parts, missing }
}

/** Calories and macros of the whole meal (deleted foods count as zero). */
export function mealTotals(meal: SavedMeal, catalog: FoodItem[]): MacroTotals {
  const { parts } = mealToParts(meal, catalog)
  return sumNutrients(parts.map((p) => nutrientsForGrams(p.food.per100g!, p.qty * p.portion.grams)))
}

/** Name search; favorites first, then (with `hour`) meals usually eaten around that time, then most used. */
export function searchMeals(meals: SavedMeal[], query: string, hour?: number): SavedMeal[] {
  const tokens = normName(query).split(' ').filter(Boolean)
  const nearHour = (m: SavedMeal) => (hour != null && m.lastHour != null && Math.abs(m.lastHour - hour) <= 1 ? 1 : 0)
  return meals
    .filter((m) => tokens.every((t) => normName(m.name).includes(t) || m.items.some((i) => normName(i.name).includes(t))))
    .sort(
      (a, b) =>
        Number(!!b.favorite) - Number(!!a.favorite) ||
        nearHour(b) - nearHour(a) ||
        b.logCount - a.logCount ||
        (b.lastLogged ?? '').localeCompare(a.lastLogged ?? '') ||
        a.name.localeCompare(b.name),
    )
}

/** Changes the amount of one food in a meal (amount ≤ 0 removes it). */
export function withItemQty(meal: SavedMeal, foodId: string, qty: number): SavedMeal {
  return { ...meal, items: qty > 0 ? meal.items.map((i) => (i.foodId === foodId ? { ...i, qty } : i)) : meal.items.filter((i) => i.foodId !== foodId) }
}

// ---------------------------------------------------------------- AppData mutations

/**
 * Points saved meals at a replaced catalog, by name: imports number their foods, so an old id can now belong to
 * another food. Items without a match get an id no food has (the meal then names them as missing).
 */
export function relinkMeals(data: AppData): AppData {
  const match = foodMatcher(data.foods)
  const relink = (i: MealItem): MealItem => ({ ...i, foodId: match({ foodName: i.name })?.id ?? `missing-${i.foodId}` })
  return { ...data, meals: data.meals.map((m) => ({ ...m, items: m.items.map(relink) })) }
}

export function upsertMeal(data: AppData, meal: SavedMeal, now = Date.now()): AppData {
  const exists = data.meals.some((m) => m.id === meal.id)
  return { ...data, meals: exists ? data.meals.map((m) => (m.id === meal.id ? meal : m)) : [...data.meals, meal], updatedAt: now }
}

export function removeMeal(data: AppData, id: string, now = Date.now()): AppData {
  return { ...data, meals: data.meals.filter((m) => m.id !== id), updatedAt: now }
}

/** Counts a use of the meal (for sorting and suggestions). */
export function markMealLogged(data: AppData, id: string, date: ISODate, now = Date.now(), hour?: number): AppData {
  return {
    ...data,
    meals: data.meals.map((m) =>
      m.id === id
        ? {
            ...m,
            logCount: m.logCount + 1,
            lastLogged: !m.lastLogged || date > m.lastLogged ? date : m.lastLogged,
            ...(hour != null ? { lastHour: hour } : {}),
          }
        : m,
    ),
    updatedAt: now,
  }
}

/** Suggested name when saving an hour of the timeline as a meal. */
export function defaultMealName(hour: number): string {
  if (hour >= 5 && hour < 11) return 'Breakfast'
  if (hour >= 11 && hour < 15) return 'Lunch'
  if (hour >= 17 && hour < 22) return 'Dinner'
  return 'Snack'
}
