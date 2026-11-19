import { hourOf } from '../lib/foodLog'
import type { FoodLogEntry } from '../lib/types'
import { undoable, undoableLog } from '../store/undo'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { t } from '../i18n'
import { IconCopy, IconMove, IconPlus, IconTrash } from './icons'
import type { MenuItem } from './ui/Menu'

/**
 * "⋯" of a journal entry being edited: duplicate (same hour), copy or move via "Where to?", delete — each with undo.
 * `close` closes the page the menu belongs to first.
 */
export function entryMenu(e: FoodLogEntry, close: () => void): MenuItem[] {
  const ui = useUI.getState()
  const hour = hourOf(e.time)
  return [
    {
      Icon: IconPlus,
      label: t('Duplicate'),
      onClick: () => {
        close()
        undoableLog(t('Duplicated'), hour, () => useStore.getState().copyFoodLogs([e.id], e.date, e.time ?? undefined))
      },
    },
    {
      Icon: IconCopy,
      label: t('Copy to …'),
      onClick: () => {
        close()
        ui.openTarget({ ids: [e.id], mode: 'copy', label: e.foodName })
      },
    },
    {
      Icon: IconMove,
      label: t('Move to …'),
      onClick: () => {
        close()
        ui.openTarget({ ids: [e.id], mode: 'move', label: e.foodName })
      },
    },
    {
      Icon: IconTrash,
      label: t('Delete'),
      onClick: () => {
        close()
        undoable(t('{name} deleted', { name: e.foodName }), () => useStore.getState().deleteFoodLogs([e.id]))
      },
    },
  ]
}
