import { useStore } from './useStore'
import { useUI } from './useUI'
import { t } from '../i18n'

/**
 * Runs a destructive data action right away and offers "Undo" in a toast — instead of asking first.
 * Undo restores the synced data as it was before the action (store `checkpoint`; device-local settings stay).
 */
export function undoable(message: string, action: () => void) {
  const undo = useStore.getState().checkpoint()
  action()
  useUI.getState().showToast(message, { label: t('Undo'), run: undo })
}

/**
 * Like `undoable`, for actions that put entries on the timeline (log, copy, paste, move): afterwards the food log
 * scrolls to `hour` and highlights the new entries ([E-11]). New entries are found by comparing ids before and after;
 * moved entries keep their ids, so pass them as `ids`.
 */
export function undoableLog(message: string, hour: number, action: () => void, ids?: string[], onUndo?: () => void) {
  const before = new Set(useStore.getState().foodLogs.map((e) => e.id))
  const undo = useStore.getState().checkpoint()
  action()
  const fresh =
    ids ??
    useStore
      .getState()
      .foodLogs.filter((e) => !before.has(e.id))
      .map((e) => e.id)
  const ui = useUI.getState()
  ui.set({ justLogged: { ids: fresh, hour, at: Date.now() } })
  ui.showToast(message, {
    label: t('Undo'),
    run: () => {
      useUI.getState().set({ justLogged: null })
      undo()
      onUndo?.()
    },
  })
}
