import { addDays, daysBetween } from './dates'
import { entryFromFood, GRAMS, hourOf, hourToTime, portionsFor, sumNutrients, type MacroTotals } from './foodLog'
import type { FoodItem, FoodLogEntry, ISODate, Portion } from './types'

/** A food you often eat around this time, with the amount you usually take. */
export interface Suggestion {
  food: FoodItem
  qty: number
  portion: Portion
  /** Number of distinct days it was eaten in the window around this hour. */
  days: number
  score: number
}

/** History window of the suggestions (days before the date). */
export const SUGGEST_DAYS = 28

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim()

/**
 * Foods eaten around `hour` (± `window` hours) on the `days` days before `date`. Each day counts once
 * per food, more recent days weigh more. The amount is the one used most recently at that time.
 * Quick adds and foods no longer in the catalog are left out.
 */
export function suggestFoods(
  logs: FoodLogEntry[],
  catalog: FoodItem[],
  hour: number,
  date: ISODate,
  { days = SUGGEST_DAYS, window = 1, limit = 6, exclude = new Set<string>() }: { days?: number; window?: number; limit?: number; exclude?: Set<string> } = {},
): Suggestion[] {
  const from = addDays(date, -days)
  const byId = new Map(catalog.map((f) => [f.id, f]))
  const byName = new Map(catalog.filter((f) => !f.isQuickAdd).map((f) => [norm(f.name), f]))
  const acc = new Map<string, { food: FoodItem; dates: Set<ISODate>; score: number; last: FoodLogEntry }>()

  for (const e of logs) {
    if (e.date < from || e.date >= date) continue
    if (Math.abs(hourOf(e.time) - hour) > window) continue
    const food = (e.foodId && byId.get(e.foodId)) || byName.get(norm(e.foodName))
    if (!food?.per100g || food.isQuickAdd || exclude.has(food.id)) continue
    const a = acc.get(food.id) ?? { food, dates: new Set<ISODate>(), score: 0, last: e }
    if (!a.dates.has(e.date)) {
      a.dates.add(e.date)
      const age = daysBetween(e.date, date) // 1 … days
      a.score += 1 - (age - 1) / (days * 2) // yesterday 1.0, a month ago ~0.5
    }
    if (e.date > a.last.date || (e.date === a.last.date && (e.time ?? '') > (a.last.time ?? ''))) a.last = e
    acc.set(food.id, a)
  }

  return [...acc.values()]
    .map(({ food, dates, score, last }) => ({ food, days: dates.size, score: Math.round(score * 1000) / 1000, ...usualAmount(food, last) }))
    .sort((a, b) => b.score - a.score || b.food.logCount - a.food.logCount || a.food.name.localeCompare(b.food.name))
    .slice(0, limit)
}

/** Amount + unit of a logged entry, expressed in a unit the food knows (falls back to grams). */
function usualAmount(food: FoodItem, e: FoodLogEntry): { qty: number; portion: Portion } {
  const unit = e.servingSize ?? 'g'
  const grams = (e.servingQty ?? 1) * (e.servingWeightG ?? 1)
  if (unit === 'g') return { qty: Math.round(grams), portion: GRAMS }
  const known = portionsFor(food).find((p) => p.label === unit)
  if (known && e.servingQty != null) return { qty: e.servingQty, portion: known }
  return { qty: Math.round(grams), portion: GRAMS }
}

/** Entries of the previous day at the same hour — for "Same as yesterday". */
export function sameHourYesterday(logs: FoodLogEntry[], date: ISODate, hour: number): FoodLogEntry[] {
  const y = addDays(date, -1)
  return logs.filter((e) => e.date === y && hourOf(e.time) === hour)
}

/** "What you usually eat now": yesterday's entries at this hour (a habit), or the foods you usually take then. */
export interface UsualMeal {
  hour: number
  source: 'yesterday' | 'foods'
  /** Short name: the foods, the first two by name and "+n". */
  names: string[]
  /** Yesterday's entries to copy (source 'yesterday'). */
  copyIds: string[]
  /** Foods with their usual amount (source 'foods'). */
  foods: Suggestion[]
  totals: MacroTotals
  /** On how many of the last `window` days this happened at this hour. */
  days: number
  window: number
  /** Further single-food suggestions, for one-tap alternatives. */
  alternatives: Suggestion[]
}

/**
 * The usual meal at `hour` on `date`, or null when the hour already has entries or there is no habit yet.
 * Yesterday's entries win when the hour was used on at least 2 of the last 7 days; otherwise the top
 * suggestion counts if it was eaten then on at least 2 days.
 */
export function usualMealAt(logs: FoodLogEntry[], catalog: FoodItem[], date: ISODate, hour: number): UsualMeal | null {
  if (logs.some((e) => e.date === date && hourOf(e.time) === hour)) return null
  const week = new Set<ISODate>()
  const from = addDays(date, -7)
  for (const e of logs) if (e.date >= from && e.date < date && hourOf(e.time) === hour) week.add(e.date)
  const yesterday = sameHourYesterday(logs, date, hour)
  const suggestions = suggestFoods(logs, catalog, hour, date, { window: 0, limit: 4 })
  if (yesterday.length && week.size >= 2) {
    const names = [...new Set(yesterday.map((e) => e.foodName))]
    // Imported entries have no food id: compare names as well.
    const ids = new Set(yesterday.map((e) => e.foodId).filter(Boolean))
    const inMeal = new Set(names.map(norm))
    return {
      hour,
      source: 'yesterday',
      names,
      copyIds: yesterday.map((e) => e.id),
      foods: [],
      totals: sumNutrients(yesterday),
      days: week.size,
      window: 7,
      alternatives: suggestions.filter((s) => !ids.has(s.food.id) && !inMeal.has(norm(s.food.name))).slice(0, 2),
    }
  }
  const top = suggestions[0]
  if (!top || top.days < 2) return null
  const entry = entryFromFood(top.food, top.qty, date, hourToTime(hour), 'preview', top.portion)
  return {
    hour,
    source: 'foods',
    names: [top.food.name],
    copyIds: [],
    foods: [top],
    totals: sumNutrients([entry]),
    days: top.days,
    window: SUGGEST_DAYS,
    alternatives: suggestions.slice(1, 3),
  }
}

/**
 * The usual meal as catalog foods with their usual amounts (entries whose food is not in the catalog are left out).
 * Yesterday's entries are found in `logs` by id and matched to the first catalog food with their food id or name.
 */
export function usualItems(meal: UsualMeal, logs: FoodLogEntry[], catalog: FoodItem[]): { food: FoodItem; qty: number; portion: Portion }[] {
  if (meal.source === 'foods') return meal.foods.map((f) => ({ food: f.food, qty: f.qty, portion: f.portion }))
  const ids = new Set(meal.copyIds)
  const out: { food: FoodItem; qty: number; portion: Portion }[] = []
  for (const e of logs) {
    if (!ids.has(e.id)) continue
    const food = catalog.find((f) => (e.foodId && f.id === e.foodId) || f.name === e.foodName)
    if (!food) continue
    const portion = portionsFor(food).find((p) => p.label === (e.servingSize ?? 'g'))
    if (portion && e.servingQty) out.push({ food, qty: e.servingQty, portion })
    else out.push({ food, qty: Math.round(e.servingQty && e.servingWeightG ? e.servingQty * e.servingWeightG : 100), portion: GRAMS })
  }
  return out
}
