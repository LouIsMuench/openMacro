import { todayISO } from '../../lib/dates'
import { duplicateFood, explodeRecipe, foodShareText, GRAMS, recipeToCustom } from '../../lib/foodLog'
import type { FoodItem } from '../../lib/types'
import { newId, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconBox, IconCopy, IconExplode, IconHeart, IconPencil, IconShare, IconTrash } from '../icons'
import type { FoodAction } from './FoodDetail'
import { addToPlate } from './plateActions'

async function share(food: FoodItem) {
  const text = foodShareText(food)
  try {
    if (navigator.share) await navigator.share({ title: food.name, text })
    else {
      await navigator.clipboard.writeText(text)
      useUI.getState().showToast('Copied to clipboard')
    }
  } catch { /* share sheet dismissed */ }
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
    list.push({ label: 'Edit', Icon: IconPencil, onClick: () => ui.set({ drawerDetailId: null, drawerEditor: { kind: isRecipe ? 'recipe' : 'food', foodId: food.id } }) })
  }
  list.push({ label: 'Share', Icon: IconShare, onClick: () => void share(food) })
  list.push({
    label: 'Favorite', Icon: IconHeart, pressed: !!food.favorite,
    onClick: () => {
      saveFood({ ...food, favorite: !food.favorite })
      ui.showToast(food.favorite ? 'Removed from favorites' : 'Added to favorites')
    },
  })
  list.push({
    label: 'Delete', Icon: IconTrash,
    onClick: () => {
      const undo = checkpoint()
      const plate = ui.plate
      deleteFood(food.id)
      ui.set({ drawerDetailId: null, plate: plate.filter((i) => i.food.id !== food.id) })
      ui.showToast(`“${food.name}” deleted`, { label: 'Undo', run: () => { undo(); useUI.getState().set({ plate }) } })
    },
  })
  if (isRecipe) {
    list.push({
      label: 'Explode', Icon: IconExplode,
      onClick: (grams) => {
        // The ingredients that make up the chosen amount go on the plate instead of the recipe.
        const { items, missing } = explodeRecipe(food, grams, useStore.getState().foods)
        for (const i of items) addToPlate(i.food, { amount: i.grams, portion: GRAMS })
        ui.set({ drawerDetailId: null })
        ui.showToast(`${items.length} ingredients added to plate${missing.length ? ` (${missing.length} no longer in your foods)` : ''}`)
      },
    })
    list.push({
      label: 'To Custom', Icon: IconBox,
      onClick: () => {
        const custom = recipeToCustom(food, newId(), todayISO())
        saveFood(custom)
        open(custom)
        ui.showToast('Saved as custom food')
      },
    })
  }
  list.push({
    label: 'Duplicate', Icon: IconCopy,
    onClick: () => {
      const copy = duplicateFood(food, newId(), todayISO())
      saveFood(copy)
      open(copy)
      ui.showToast('Duplicated')
    },
  })
  return list
}
