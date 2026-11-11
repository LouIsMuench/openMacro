import { IconCheck, IconCopy, IconPencil, IconTrash } from '../../components/icons'
import { entryGrams, formatEntryAmount, isGramEditable } from '../../lib/foodLog'
import { eu, fmt0, fmtE } from '../../lib/format'
import type { useEntryDrag } from '../../components/useEntryDrag'
import { useSwipe } from '../../components/useSwipe'
import type { FoodLogEntry } from '../../lib/types'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { t } from '../../i18n'

/** Avatar: a neutral circle; the letter carries the colour of the entry's dominant macro (by calories). */
export function EntryAvatar({ e }: { e: FoodLogEntry }) {
  const p = 4 * (e.protein ?? 0),
    c = 4 * (e.carbs ?? 0),
    f = 9 * (e.fat ?? 0)
  const color = p >= c && p >= f ? 'text-protein' : c >= f ? 'text-carbs' : 'text-fat'
  return (
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-body font-bold ${color}`}>
      {e.foodName.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

function MacroLine({ n }: { n: Pick<FoodLogEntry, 'calories' | 'protein' | 'fat' | 'carbs'> }) {
  return (
    <span className="tabular-nums">
      {fmtE(n.calories)} {eu()} {fmt0(n.protein)}
      {t('P')} {fmt0(n.fat)}
      {t('F')} {fmt0(n.carbs)}
      {t('C')}
    </span>
  )
}

export function EntryCard({
  e,
  dragging,
  dragProps,
  consumeClick,
  selecting,
  selected,
  swipeEnabled,
  fresh = false,
}: {
  e: FoodLogEntry
  dragging: boolean
  dragProps: ReturnType<ReturnType<typeof useEntryDrag>['handlers']> | Record<string, never>
  consumeClick(): boolean
  /** Multi-select mode: a tap toggles the entry instead of opening it. */
  selecting: boolean
  selected: boolean
  /** Off while selecting or while another entry is being dragged. */
  swipeEnabled: boolean
  /** Just logged: briefly highlighted ([E-11]). */
  fresh?: boolean
}) {
  const { toggleSelected, setClipboard, showToast } = useUI.getState()
  // Swipe left → delete (undo), right → copy to the clipboard (then paste at an hour or another day).
  const swipe = useSwipe((action) => {
    if (action === 'delete') undoable(t('{name} deleted', { name: e.foodName }), () => useStore.getState().deleteFoodLogs([e.id]))
    else {
      setClipboard({ ids: [e.id], mode: 'copy', label: e.foodName })
      showToast(t('Copied – tap Paste at an hour'))
    }
  }, swipeEnabled)
  const open = () => {
    if (consumeClick() || swipe.consumeSwipe()) return // release after a drag or swipe, not a tap
    if (selecting) toggleSelected(e.id)
    else useUI.getState().set({ editEntryId: e.id })
  }
  const g = entryGrams(e)
  return (
    <li className="relative overflow-hidden rounded-card" data-entry>
      {swipe.direction && (
        <div
          aria-hidden
          className={`absolute inset-0 flex items-center rounded-card bg-surface-3 px-5 text-body font-medium ${swipe.direction === 'left' ? 'justify-end' : 'justify-start'}`}
        >
          {swipe.direction === 'left' ? (
            <span className="flex items-center gap-2">
              <IconTrash width={20} height={20} />
              {t('Delete')}
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <IconCopy width={20} height={20} />
              {t('Copy')}
            </span>
          )}
        </div>
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: tap target for touch; the edit button is the keyboard path */}
      <div
        {...dragProps}
        {...swipe.handlers}
        onClick={open}
        onPointerDown={(ev) => {
          dragProps.onPointerDown?.(ev)
          swipe.handlers.onPointerDown(ev)
        }}
        ref={swipe.ref}
        className={`relative flex touch-pan-y select-none items-center gap-3 rounded-card px-3 py-3 [-webkit-touch-callout:none] ${selected ? 'bg-select outline-2 -outline-offset-2 outline-accent' : 'bg-surface'} ${dragging ? 'opacity-30' : ''} ${fresh && !selected ? 'entry-fresh' : ''}`}
      >
        {/* The avatar starts multi-select (and toggles while selecting). */}
        <button
          className="shrink-0 rounded-full"
          aria-label={t('Select {name}', { name: e.foodName })}
          aria-pressed={selected}
          onClick={(ev) => {
            ev.stopPropagation()
            toggleSelected(e.id)
          }}
        >
          {selecting ? (
            <span className={`grid h-10 w-10 place-items-center rounded-full border-2 ${selected ? 'border-accent bg-select text-accent' : 'border-line'}`}>
              {selected && <IconCheck width={20} height={20} />}
            </span>
          ) : (
            <EntryAvatar e={e} />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-body font-semibold">{e.foodName}</div>
          <div className="truncate text-label text-muted">
            <MacroLine n={e} />
            {isGramEditable(e) && g != null ? ` • ${formatEntryAmount(e)}` : ''}
          </div>
        </div>
        {!selecting && (
          <button
            className="hit-44 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3"
            aria-label={t('Edit {name}', { name: e.foodName })}
            onClick={(ev) => {
              ev.stopPropagation()
              open()
            }}
          >
            <IconPencil width={16} height={16} />
          </button>
        )}
      </div>
    </li>
  )
}
