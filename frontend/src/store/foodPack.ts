import { todayISO } from '../lib/dates'
import { packFoods, parseFoodPack } from '../lib/foodPack'
import type { FoodItem } from '../lib/types'
import { shareFile } from '../platform'
import { t, tn } from '../i18n'
import { undoable } from './undo'
import { useStore } from './useStore'

export const foodPackFileName = (today = todayISO()) => `openmacro-foods-${today}.json`

/** Shares catalog entries as a pack file; a recipe among them brings its ingredients (lib/foodPack). */
export async function shareFoodPack(chosen: FoodItem[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const pack = packFoods(useStore.getState().foods, chosen, todayISO())
  return shareFile(foodPackFileName(), JSON.stringify(pack), t('Share foods'))
}

/** Adds the foods of a pack file to the catalog (an id already here is updated, its use count kept). */
export function importFoodPack(payload: unknown): number {
  const foods = parseFoodPack(payload, todayISO())
  if (!foods?.length) throw new Error(t('This file holds no foods.'))
  undoable(tn(foods.length, '{n} food added', '{n} foods added'), () => {
    const { saveFood } = useStore.getState()
    for (const f of foods) saveFood(f)
  })
  return foods.length
}
