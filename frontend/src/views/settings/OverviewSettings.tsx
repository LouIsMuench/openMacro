import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { IconChevron, IconChevronDown, IconChevronUp, IconDots } from '../../components/icons'
import { Sheet } from '../../components/Sheet'
import { ListRow } from '../../components/ui/ListRow'
import { Notice } from '../../components/ui/Notice'
import { Switch } from '../../components/ui/Switch'
import { t, tn, type TKey } from '../../i18n'
import { nutrientLabel } from '../../i18n/nutrients'
import { nutrientByKey } from '../../lib/nutrients'
import {
  isDefaultOverviewLayout,
  moveCard,
  moveSection,
  normalizeOverviewLayout,
  setCardVisible,
  setSectionVisible,
  type OverviewCardId,
  type OverviewLayout,
  type OverviewSectionId,
} from '../../lib/overviewLayout'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { SECTION_TITLE } from '../Dashboard'

const CARD_TITLE: Record<OverviewCardId, TKey | (() => string)> = {
  weekList: 'Week list',
  monthReview: 'Last month',
  trendWeight: 'Trend weight',
  expenditure: 'Expenditure',
  energyBalance: 'Energy balance',
  goalProgress: 'Goal Progress',
  balance30: 'Energy balance – last 30 days',
  weighIns: 'Weigh-ins',
  foodLogging: 'Food Logging',
  protein: 'Protein',
  fiber: () => nutrientLabel(nutrientByKey('fiber')!),
  sugars: () => nutrientLabel(nutrientByKey('Sugars (g)')!),
  micros: 'Micronutrients',
  macros: 'Macros',
  scaleWeight: 'Scale Weight',
  bodyFat: 'Body Fat',
  steps: 'Steps',
}

const cardTitle = (id: OverviewCardId) => {
  const v = CARD_TITLE[id]
  return typeof v === 'function' ? v() : t(v)
}

/** Stores a changed layout (absent when it equals the default) with an "Undo" toast. */
function save(next: OverviewLayout, message = t('Overview updated')) {
  undoable(message, () => useStore.getState().updateSettings({ overviewLayout: isDefaultOverviewLayout(next) ? undefined : next }))
}

interface Item {
  id: string
  title: string
  hidden: boolean
}

/**
 * A list whose rows can be reordered: drag the handle, press ↑/↓ on it, or tap it for "Move up / down".
 * `render` draws the rest of the row (title, switch, …).
 */
function ReorderList<T extends Item>({ items, onMove, render }: { items: T[]; onMove(id: string, to: number): void; render(item: T): ReactNode }) {
  const [drag, setDrag] = useState<{ index: number; dy: number; h: number; moved: boolean } | null>(null)
  const start = useRef<{ y: number; pointer: number } | null>(null)
  const [menuFor, setMenuFor] = useState<number | null>(null)

  const target = drag ? Math.max(0, Math.min(items.length - 1, drag.index + Math.round(drag.dy / drag.h))) : -1
  const shift = (i: number) => {
    if (!drag?.moved || i === drag.index) return 0
    if (drag.index < target && i > drag.index && i <= target) return -drag.h
    if (drag.index > target && i < drag.index && i >= target) return drag.h
    return 0
  }

  const down = (e: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    const row = e.currentTarget.closest('li')
    start.current = { y: e.clientY, pointer: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ index, dy: 0, h: row?.getBoundingClientRect().height || 56, moved: false })
  }
  const move = (e: ReactPointerEvent) => {
    if (!drag || !start.current || e.pointerId !== start.current.pointer) return
    const dy = e.clientY - start.current.y
    setDrag({ ...drag, dy, moved: drag.moved || Math.abs(dy) > 6 })
  }
  const up = (e: ReactPointerEvent) => {
    if (!drag || !start.current || e.pointerId !== start.current.pointer) return
    start.current = null
    const d = drag
    setDrag(null)
    if (d.moved) {
      if (target !== d.index) onMove(items[d.index].id, target)
    } else setMenuFor(d.index)
  }
  const cancel = () => {
    start.current = null
    setDrag(null)
  }
  const key = (e: KeyboardEvent, index: number) => {
    if (e.key === 'ArrowUp' && index > 0) onMove(items[index].id, index - 1)
    else if (e.key === 'ArrowDown' && index < items.length - 1) onMove(items[index].id, index + 1)
    else return
    e.preventDefault()
  }
  const menuItem = menuFor != null ? items[menuFor] : null

  return (
    <>
      <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
        {items.map((item, i) => {
          const active = drag?.moved && drag.index === i
          return (
            <li
              key={item.id}
              className={`relative flex min-h-14 items-center gap-2 py-1.5 pl-1 pr-4 ${active ? 'z-10 bg-surface-2' : drag?.moved ? 'bg-surface transition-transform duration-[var(--motion-fast)]' : 'bg-surface'}`}
              style={{ transform: `translateY(${active ? drag.dy : shift(i)}px)` }}
            >
              <button
                type="button"
                className="hit-44 grid h-11 w-11 shrink-0 cursor-grab touch-none place-items-center rounded-full text-muted"
                aria-label={t('Move {name}', { name: item.title })}
                aria-haspopup="dialog"
                onPointerDown={(e) => down(e, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={cancel}
                onKeyDown={(e) => key(e, i)}
                onClick={(e) => {
                  // Keyboard "Enter"/"Space" (no pointer down before) opens the menu; pointer taps are handled in `up`.
                  if (e.detail === 0) setMenuFor(i)
                }}
              >
                <span className="flex" aria-hidden>
                  <IconDots width={20} height={20} className="-mr-3" />
                  <IconDots width={20} height={20} />
                </span>
              </button>
              {render(item)}
            </li>
          )
        })}
      </ul>
      <Sheet open={menuItem != null} onClose={() => setMenuFor(null)} title={menuItem?.title ?? ''} size="auto">
        <div className="divide-y divide-line py-2">
          {menuFor != null && menuFor > 0 && (
            <ListRow
              Icon={IconChevronUp}
              title={t('Move up')}
              chevron={false}
              onClick={() => {
                onMove(items[menuFor].id, menuFor - 1)
                setMenuFor(null)
              }}
            />
          )}
          {menuFor != null && menuFor < items.length - 1 && (
            <ListRow
              Icon={IconChevronDown}
              title={t('Move down')}
              chevron={false}
              onClick={() => {
                onMove(items[menuFor].id, menuFor + 1)
                setMenuFor(null)
              }}
            />
          )}
        </div>
      </Sheet>
    </>
  )
}

/** More → Overview: sections of the Overview (order, on/off); each opens a sheet with its cards. */
export function OverviewSettings() {
  const stored = useStore((s) => s.settings.overviewLayout)
  const layout = normalizeOverviewLayout(stored)
  const [open, setOpen] = useState<OverviewSectionId | null>(null)
  const section = open ? layout.sections.find((s) => s.id === open)! : null

  const sections = layout.sections.map((s) => ({ ...s, title: t(SECTION_TITLE[s.id]), hidden: !!s.hidden }))
  const cards = section ? section.cards.map((c) => ({ id: c.id, title: cardTitle(c.id), hidden: !!c.hidden })) : []

  return (
    <div className="space-y-3 pt-2">
      <Notice>{t('Drag the handle to reorder, or tap it. Switches show or hide.')}</Notice>
      <ReorderList
        items={sections}
        onMove={(id, to) => save(moveSection(layout, id as OverviewSectionId, to))}
        render={(s) => {
          const shown = s.cards.filter((c) => !c.hidden).length
          return (
            <>
              <button
                type="button"
                className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left ${s.hidden ? 'text-muted' : ''}`}
                onClick={() => setOpen(s.id)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{s.title}</span>
                  <span className="block text-label text-muted">{tn(s.cards.length, '{shown} of {n} card', '{shown} of {n} cards', { shown })}</span>
                </span>
                <IconChevron width={20} height={20} className="shrink-0 text-muted" aria-hidden />
              </button>
              <Switch checked={!s.hidden} label={t('Show {name}', { name: s.title })} onChange={(on) => save(setSectionVisible(layout, s.id, on))} />
            </>
          )
        }}
      />
      {stored && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            className="btn-text"
            onClick={() => undoable(t('Overview reset'), () => useStore.getState().updateSettings({ overviewLayout: undefined }))}
          >
            {t('Reset to defaults')}
          </button>
        </div>
      )}

      <Sheet open={section != null} onClose={() => setOpen(null)} title={section ? t(SECTION_TITLE[section.id]) : ''}>
        {section && (
          <div className="space-y-3 pb-4">
            <section className="overflow-hidden rounded-card bg-surface">
              <ListRow
                title={t('Show section')}
                control={
                  <Switch
                    checked={!section.hidden}
                    label={t('Show {name}', { name: t(SECTION_TITLE[section.id]) })}
                    onChange={(on) => save(setSectionVisible(layout, section.id, on))}
                  />
                }
              />
            </section>
            <h2 className="px-4 pt-2 text-label font-semibold text-muted">{t('Cards')}</h2>
            <ReorderList
              items={cards}
              onMove={(id, to) => save(moveCard(layout, id as OverviewCardId, to))}
              render={(c) => (
                <>
                  <span className={`min-w-0 flex-1 text-body ${c.hidden ? 'text-muted' : ''}`}>{c.title}</span>
                  <Switch
                    checked={!c.hidden}
                    label={t('Show {name}', { name: c.title })}
                    onChange={(on) => save(setCardVisible(layout, c.id as OverviewCardId, on))}
                  />
                </>
              )}
            />
          </div>
        )}
      </Sheet>
    </div>
  )
}
