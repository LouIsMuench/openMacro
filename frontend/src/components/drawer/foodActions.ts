import { todayISO } from '../../lib/dates'
import { duplicateFood, explodeRecipe, foodShareText, GRAMS, prefillFromEntry, recipeToCustom } from '../../lib/foodLog'
import type { FoodItem, FoodLogEntry } from '../../lib/types'
import { shareText } from '../../platform'
import { undoable } from '../../store/undo'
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
 * `undoable` for logger actions that also move the logger (open a page, change the plate): "Undo" restores the data
 * as before, then `restoreUI` puts the logger back (store/undo only restores data).
 */
export function undoableInDrawer(message: string, action: () => void, restoreUI: () => void) {
  const undo = useStore.getState().checkpoint()
  action()
  useUI.getState().showToast(message, {
    label: t('Undo'),
    run: () => {
      undo()
      restoreUI()
    },
  })
}

/**
 * After "Undo" removed the new food `id` again: only a logger page that still shows it moves (to `backTo`, null =
 * search), an editor on it closes and plate lines with it go. Whatever else the user opened in the meantime stays.
 */
export function leaveRemovedFood(id: string, backTo: string | null) {
  const s = useUI.getState()
  s.set({
    ...(s.drawerDetailId === id ? { drawerDetailId: backTo } : {}),
    ...(s.drawerEditor?.foodId === id ? { drawerEditor: null } : {}),
    ...(s.plate.some((i) => i.food?.id === id) ? { plate: s.plate.filter((i) => i.food?.id !== id) } : {}),
  })
}

/**
 * Actions of a food's detail page in the drawer. Edit / Explode / To Custom only where they apply;
 * deleting is undoable instead of asking first.
 */
export function foodActions(food: FoodItem): FoodAction[] {
  const { saveFood, deleteFood } = useStore.getState()
  const ui = useUI.getState()
  const isRecipe = food.source === 'recipe'
  const open = (f: FoodItem) => ui.set({ drawerDetailId: f.id })
  /** Saves a new food made from this one and opens it; "Undo" removes it and, if its page is still open, returns here. */
  const saveCopy = (copy: FoodItem, message: string) =>
    undoableInDrawer(
      message,
      () => {
        saveFood(copy)
        open(copy)
      },
      () => leaveRemovedFood(copy.id, food.id),
    )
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
    onClick: () => saveCopy(duplicateFood(food, newId(), todayISO()), t('Duplicated')),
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
      onClick: () => saveCopy(recipeToCustom(food, newId(), todayISO()), t('Saved as custom food')),
    })
  }
  list.push({
    label: t('Delete from catalog'),
    Icon: IconTrash,
    group: 'delete',
    onClick: () => {
      const plate = ui.plate
      undoableInDrawer(
        t('{name} deleted', { name: food.name }),
        () => {
          deleteFood(food.id)
          ui.set({ drawerDetailId: null, plate: plate.filter((i) => i.food?.id !== food.id) })
        },
        () => useUI.getState().set({ plate }),
      )
    },
  })
  return list
}

/** Heart on a food's page: favorite on / off, with "Undo". */
export function toggleFavorite(food: FoodItem) {
  undoable(food.favorite ? t('Removed from favorites') : t('Added to favorites'), () => useStore.getState().saveFood({ ...food, favorite: !food.favorite }))
}

// Lives in lib/foodLog; the name stays importable from here until Paket 32.
export { prefillFromEntry }

/** Opens the logger's food editor, filled from a journal entry. */
export function saveEntryAsFood(e: FoodLogEntry) {
  const ui = useUI.getState()
  ui.openDrawer(Number((e.time ?? '12:00').slice(0, 2)), 'search')
  ui.set({ drawerEditor: { kind: 'food', prefill: prefillFromEntry(e), stamp: Date.now() } })
}
