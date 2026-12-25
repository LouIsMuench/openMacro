import { todayISO } from '../lib/dates'
import { newFromPack, packFoods, parseFoodPack } from '../lib/foodPack'
import type { FoodItem } from '../lib/types'
import { shareFile } from '../platform'
import { t, tn } from '../i18n'
import { undoable } from './undo'
import { useStore } from './useStore'
import { useUI } from './useUI'

export const foodPackFileName = (today = todayISO()) => `openmacro-foods-${today}.json`

/** Shares catalog entries as a pack file; a recipe among them brings its ingredients (lib/foodPack). */
export async function shareFoodPack(chosen: FoodItem[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const pack = packFoods(useStore.getState().foods, chosen, todayISO())
  return shareFile(foodPackFileName(), JSON.stringify(pack), t('Share foods'))
}

/** Adds the foods of a pack file that the catalog does not have yet; entries already here stay as they are. */
export function importFoodPack(payload: unknown): void {
  const pack = parseFoodPack(payload, todayISO())
  if (!pack?.length) throw new Error(t('This file holds no foods.'))
  const foods = newFromPack(useStore.getState().foods, pack)
  if (!foods.length) {
    useUI.getState().showToast(t('Nothing new – you already have these foods.'))
    return
  }
  undoable(tn(foods.length, '{n} food added', '{n} foods added'), () => {
    const { saveFood } = useStore.getState()
    for (const f of foods) saveFood(f)
  })
}
