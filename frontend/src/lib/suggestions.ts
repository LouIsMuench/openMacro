import { addDays } from './dates'
import { GRAMS, hourOf, portionsFor } from './foodLog'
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
  { days = 28, window = 1, limit = 6, exclude = new Set<string>() }: { days?: number; window?: number; limit?: number; exclude?: Set<string> } = {},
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
      const age = (Date.parse(date) - Date.parse(e.date)) / 86_400_000 // 1 … days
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
