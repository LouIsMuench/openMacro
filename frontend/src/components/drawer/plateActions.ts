import { defaultAmount } from '../../lib/foodLog'
import type { FoodItem, Portion } from '../../lib/types'
import { newId } from '../../store/useStore'
import { useUI } from '../../store/useUI'

/** Puts a food on the plate — with its usual amount and unit ("2 servings", "250 ml") unless one is chosen. */
export function addToPlate(food: FoodItem, chosen?: { amount: number; portion: Portion }) {
  const { amount, portion } = chosen ?? defaultAmount(food)
  useUI.setState((s) => ({ plate: [...s.plate, { key: newId(), food, amount: String(amount), portion }] }))
}
