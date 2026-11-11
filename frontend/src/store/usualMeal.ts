import { useMemo } from 'react'
import { t } from '../i18n'
import { entryFromFood, GRAMS, hourToTime, portionsFor } from '../lib/foodLog'
import { usualMealAt, type Suggestion, type UsualMeal } from '../lib/suggestions'
import type { FoodItem, ISODate, Portion } from '../lib/types'
import { undoableLog } from './undo'
import { useUI } from './useUI'
import { newId, useStore } from './useStore'

/** The usual meal at one of `hours` (first that has one), recomputed when the log or catalog changes. */
export function useUsualMeal(date: ISODate, hours: number[]): UsualMeal | null {
  const logs = useStore((s) => s.foodLogs)
  const foods = useStore((s) => s.foods)
  const key = hours.join(',')
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `hours`
  return useMemo(() => {
    for (const h of hours) {
      const m = usualMealAt(logs, foods, date, h)
      if (m) return m
    }
    return null
  }, [logs, foods, date, key])
}

/** Logs the usual meal at its hour on `date` (undo in the toast). */
export function logUsualMeal(meal: UsualMeal, date: ISODate) {
  const time = hourToTime(meal.hour)
  const { copyFoodLogs, addFoodLogs } = useStore.getState()
  undoableLog(t('Logged at {time}', { time }), meal.hour, () => {
    // Same hour as yesterday: keep each entry's own time (08:05, 08:40 …).
    if (meal.source === 'yesterday') copyFoodLogs(meal.copyIds, date)
    else addFoodLogs(meal.foods.map((f) => entryFromFood(f.food, f.qty, date, time, newId(), f.portion)))
  })
}

/** The usual meal as catalog foods with their usual amounts (entries whose food is not in the catalog are left out). */
function usualItems(meal: UsualMeal): { food: FoodItem; qty: number; portion: Portion }[] {
  if (meal.source === 'foods') return meal.foods.map((f) => ({ food: f.food, qty: f.qty, portion: f.portion }))
  const { foodLogs, foods } = useStore.getState()
  const ids = new Set(meal.copyIds)
  const out: { food: FoodItem; qty: number; portion: Portion }[] = []
  for (const e of foodLogs) {
    if (!ids.has(e.id)) continue
    const food = foods.find((f) => (e.foodId && f.id === e.foodId) || f.name === e.foodName)
    if (!food) continue
    const portion = portionsFor(food).find((p) => p.label === (e.servingSize ?? 'g'))
    if (portion && e.servingQty) out.push({ food, qty: e.servingQty, portion })
    else out.push({ food, qty: Math.round(e.servingQty && e.servingWeightG ? e.servingQty * e.servingWeightG : 100), portion: GRAMS })
  }
  return out
}

/**
 * Opens the usual meal in the food logger to adjust it before logging: one food opens its page with the usual
 * amount, several go onto the plate with their amounts. Falls back to logging directly when none is in the catalog.
 */
export function openUsualMeal(meal: UsualMeal, date: ISODate) {
  const items = usualItems(meal)
  if (!items.length) return logUsualMeal(meal, date)
  const ui = useUI.getState()
  ui.selectDate(date)
  ui.openDrawer(meal.hour)
  if (items.length === 1) {
    const [{ food, qty, portion }] = items
    ui.set({ drawerDetailId: food.id, drawerDetailInitial: { foodId: food.id, amount: qty, portion } })
    return
  }
  ui.set({ plate: [...useUI.getState().plate, ...items.map((i) => ({ key: newId(), food: i.food, amount: String(i.qty), portion: i.portion }))] })
}

/** Logs one suggested food with its usual amount. */
export function logSuggestion(s: Suggestion, date: ISODate, hour: number) {
  const time = hourToTime(hour)
  undoableLog(t('Logged at {time}', { time }), hour, () => useStore.getState().addFoodLogs([entryFromFood(s.food, s.qty, date, time, newId(), s.portion)]))
}

/** "Oats, Milk +1" */
export const mealTitle = (m: UsualMeal) => (m.names.length > 2 ? `${m.names.slice(0, 2).join(', ')} +${m.names.length - 2}` : m.names.join(', '))
