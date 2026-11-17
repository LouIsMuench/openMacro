import { defaultAmount } from '../../lib/foodLog'
import type { FoodItem, Portion } from '../../lib/types'
import { newId } from '../../store/useStore'
import { type QuickValues, useUI } from '../../store/useUI'

// The plate's arithmetic lives in lib/foodLog; these names stay importable from here until Paket 32.
export { itemNutrients, itemValid, plateEntry, plateGrams, plateNutrients } from '../../lib/foodLog'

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
