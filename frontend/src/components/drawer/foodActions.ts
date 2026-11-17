import { todayISO } from '../../lib/dates'
import { duplicateFood, explodeRecipe, foodShareText, GRAMS, prefillFromEntry, recipeToCustom } from '../../lib/foodLog'
import type { FoodItem, FoodLogEntry } from '../../lib/types'
import { shareText } from '../../platform'
import { newId, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconBox, IconCopy, IconExplode, IconPencil, IconShare, IconTrash } from '../icons'
import type { FoodAction } from './FoodDetail'
import { addToPlate } from './plateActions'
import { t } from '../../i18n'

async function share(food: FoodItem) {
  if ((await shareText(food.name, foodShareText(food))) === 'copied') useUI.getState().showToast(t('Copied to clipboard'))
}

/**
 * Actions of a food's detail page in the drawer. Edit / Explode / To Custom only where they apply;
 * deleting is undoable instead of asking first.
 */
export function foodActions(food: FoodItem): FoodAction[] {
  const { saveFood, deleteFood, checkpoint } = useStore.getState()
  const ui = useUI.getState()
  const isRecipe = food.source === 'recipe'
  const open = (f: FoodItem) => ui.set({ drawerDetailId: f.id })
  const list: FoodAction[] = []

  if (isRecipe || food.source === 'custom') {
    list.push({
      label: t('Edit'),
      Icon: IconPencil,
      onClick: () => ui.set({ drawerDetailId: null, drawerEditor: { kind: isRecipe ? 'recipe' : 'food', foodId: food.id } }),
    })
  }
  list.push({
    label: t('Duplicate'),
    Icon: IconCopy,
    onClick: () => {
      const copy = duplicateFood(food, newId(), todayISO())
      saveFood(copy)
      open(copy)
      ui.showToast(t('Duplicated'))
    },
  })
  list.push({ label: t('Share'), Icon: IconShare, onClick: () => void share(food) })
  if (isRecipe) {
    list.push({
      label: t('Explode'),
      Icon: IconExplode,
      group: 'recipe',
      onClick: (grams) => {
        // The ingredients that make up the chosen amount go on the plate instead of the recipe.
        const { items, missing } = explodeRecipe(food, grams, useStore.getState().foods)
        for (const i of items) addToPlate(i.food, { amount: i.grams, portion: GRAMS })
        ui.set({ drawerDetailId: null })
        ui.showToast(
          `${t('{n} ingredients added to plate', { n: items.length })}${missing.length ? ` (${t('{n} no longer in your foods', { n: missing.length })})` : ''}`,
        )
      },
    })
    list.push({
      label: t('To Custom'),
      Icon: IconBox,
      group: 'recipe',
      onClick: () => {
        const custom = recipeToCustom(food, newId(), todayISO())
        saveFood(custom)
        open(custom)
        ui.showToast(t('Saved as custom food'))
      },
    })
  }
  list.push({
    label: t('Delete from catalog'),
    Icon: IconTrash,
    group: 'delete',
    onClick: () => {
      const undo = checkpoint()
      const plate = ui.plate
      deleteFood(food.id)
      ui.set({ drawerDetailId: null, plate: plate.filter((i) => i.food?.id !== food.id) })
      ui.showToast(t('{name} deleted', { name: food.name }), {
        label: t('Undo'),
        run: () => {
          undo()
          useUI.getState().set({ plate })
        },
      })
    },
  })
  return list
}

/** Heart on a food's page: favorite on / off. */
export function toggleFavorite(food: FoodItem) {
  useStore.getState().saveFood({ ...food, favorite: !food.favorite })
  useUI.getState().showToast(food.favorite ? t('Removed from favorites') : t('Added to favorites'))
}

// Lives in lib/foodLog; the name stays importable from here until Paket 32.
export { prefillFromEntry }

/** Opens the logger's food editor, filled from a journal entry. */
export function saveEntryAsFood(e: FoodLogEntry) {
  const ui = useUI.getState()
  ui.openDrawer(Number((e.time ?? '12:00').slice(0, 2)), 'search')
  ui.set({ drawerEditor: { kind: 'food', prefill: prefillFromEntry(e), stamp: Date.now() } })
}
