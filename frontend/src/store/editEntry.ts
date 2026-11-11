import { isGramEditable } from '../lib/foodLog'
import type { FoodItem, FoodLogEntry } from '../lib/types'
import { useStore } from './useStore'
import { useUI } from './useUI'

/** The catalog food a journal entry was logged from (by id, else by name). */
export function entryFood(e: FoodLogEntry, foods: FoodItem[] = useStore.getState().foods): FoodItem | undefined {
  return foods.find((f) => f.id === e.foodId) ?? foods.find((f) => f.name === e.foodName)
}

/**
 * Tap on a journal entry: entries of a catalog food open the same food page as logging, in "edit" mode (amount, unit,
 * day and hour; nothing applies before "Save"). Others (quick entries, imports without a food) open the small
 * entry sheet.
 */
export function editEntry(e: FoodLogEntry) {
  const ui = useUI.getState()
  const food = entryFood(e)
  if (!food?.per100g || !isGramEditable(e)) return ui.set({ editEntryId: e.id })
  ui.selectDate(e.date)
  ui.openDrawer(Number((e.time ?? '12:00').slice(0, 2)))
  ui.set({ drawerEditEntryId: e.id })
}
