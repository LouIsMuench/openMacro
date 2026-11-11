import { IconCheck, IconCopy, IconTrash } from '../../components/icons'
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
    <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-body font-bold ${color}`}>
      {e.foodName.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** "500 g · 61 P · 2 F · 20 K" (the amount only where it means something). */
function DetailLine({ e }: { e: FoodLogEntry }) {
  const g = entryGrams(e)
  const parts = [
    ...(isGramEditable(e) && g != null ? [formatEntryAmount(e)] : []),
    `${fmt0(e.protein)} ${t('P')}`,
    `${fmt0(e.fat)} ${t('F')}`,
    `${fmt0(e.carbs)} ${t('C')}`,
  ]
  return <span className="tabular-nums">{parts.join(' · ')}</span>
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
  const swipe = useSwipe<HTMLButtonElement>((action) => {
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
      {/* The whole card opens the entry (keyboard too); while selecting it toggles the entry. */}
      <button
        type="button"
        aria-pressed={selecting ? selected : undefined}
        {...dragProps}
        {...swipe.handlers}
        onClick={open}
        onPointerDown={(ev) => {
          dragProps.onPointerDown?.(ev)
          swipe.handlers.onPointerDown(ev)
        }}
        ref={swipe.ref}
        className={`relative flex w-full touch-pan-y select-none items-center gap-3 rounded-card px-3 py-3 text-left [-webkit-touch-callout:none] ${selected ? 'bg-select outline-2 -outline-offset-2 outline-accent' : 'bg-surface'} ${dragging ? 'opacity-30' : ''} ${fresh && !selected ? 'entry-fresh' : ''}`}
      >
        {/* Name for screen readers: "Edit Toast …" / "Select Toast …" — the visible text stays part of it. */}
        <span className="sr-only">{selecting ? t('Select') : t('Edit')} </span>
        {/* The letter is decoration; multi-select starts from the day menu ([C-04]). */}
        {selecting ? (
          <span
            aria-hidden
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 ${selected ? 'border-accent bg-select text-accent' : 'border-line'}`}
          >
            {selected && <IconCheck width={20} height={20} />}
          </span>
        ) : (
          <EntryAvatar e={e} />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-body font-semibold">{e.foodName}</span>
            <span className="shrink-0 text-body tabular-nums">
              {fmtE(e.calories)} {eu()}
            </span>
          </span>
          <span className="block truncate text-label text-muted">
            <DetailLine e={e} />
          </span>
        </span>
      </button>
    </li>
  )
}
