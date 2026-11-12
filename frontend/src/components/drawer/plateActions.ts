import { defaultAmount, entryFromFood, nutrientsForGrams, quickAddEntry, sumNutrients } from '../../lib/foodLog'
import { parseNum } from '../../lib/format'
import type { FoodItem, FoodLogEntry, ISODate, Portion } from '../../lib/types'
import { newId } from '../../store/useStore'
import { type PlateItem, type QuickValues, useUI } from '../../store/useUI'

/** Puts a food on the plate — with its usual amount and unit ("2 servings", "250 ml") unless one is chosen. */
export function addToPlate(food: FoodItem, chosen?: { amount: number; portion: Portion }): string {
  const { amount, portion } = chosen ?? defaultAmount(food)
  const key = newId()
  useUI.setState((s) => ({ plate: [...s.plate, { key, food, amount: String(amount), portion }] }))
  return key
}

/** Puts a quick entry on the plate as its own line (no food). */
export function addQuickToPlate(quick: QuickValues) {
  useUI.setState((s) => ({ plate: [...s.plate, { key: newId(), amount: '1', portion: { label: 'serving', grams: 0 }, quick }] }))
}

export const plateGrams = (i: PlateItem) => (parseNum(i.amount) ?? 0) * i.portion.grams

/** Energy and macros of one plate line. */
export const itemNutrients = (i: PlateItem) =>
  i.quick
    ? { calories: i.quick.calories, protein: i.quick.protein, carbs: i.quick.carbs, fat: i.quick.fat }
    : nutrientsForGrams(i.food!.per100g!, plateGrams(i))

export const plateNutrients = (items: PlateItem[]) => sumNutrients(items.map(itemNutrients))

/** A line can be logged: a quick entry with values, or a food with an amount above zero. */
export const itemValid = (i: PlateItem) => (i.quick ? i.quick.calories > 0 || i.quick.protein + i.quick.carbs + i.quick.fat > 0 : plateGrams(i) > 0)

/** The journal entry a plate line becomes. */
export function plateEntry(i: PlateItem, date: ISODate, time: string, id = newId()): FoodLogEntry {
  return i.quick ? quickAddEntry(i.quick, date, time, id) : entryFromFood(i.food!, parseNum(i.amount)!, date, time, id, i.portion)
}
