import { useStore } from './useStore'
import { useUI } from './useUI'

/**
 * Runs a destructive data action right away and offers "Undo" in a toast — instead of asking first.
 * Restores entries, day totals, catalog, goals and targets as they were before the action.
 */
export function undoable(message: string, action: () => void) {
  const undo = useStore.getState().checkpoint()
  action()
  useUI.getState().showToast(message, { label: 'Undo', run: undo })
}
