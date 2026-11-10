import { useMemo, useRef, useState, type ReactNode } from 'react'
import { collapseEmptyHours, type TimelineRow } from '../lib/timeline'
import { useCurrentHour } from '../store/clock'

const NO_HOURS: number[] = []
import {
  IconBarcode,
  IconCalendar,
  IconChef,
  IconCopy,
  IconDots,
  IconFlame,
  IconMove,
  IconPaste,
  IconPlus,
  IconScale,
  IconSearch,
  IconSliders,
  IconTrash,
} from '../components/icons'
import { addDays, todayISO } from '../lib/dates'
import { groupByHour, hourToTime, sumNutrients } from '../lib/foodLog'
import { fmt0, formatDate, toEnergy } from '../lib/format'
import { addWater, DEFAULT_WATER_GOAL_ML, WATER_STEP_ML, waterFraction } from '../lib/water'
import { weekOf } from '../lib/insights'
import { useEntryDrag } from '../components/useEntryDrag'
import type { ISODate } from '../lib/types'
import { useDayLogs, useDayTotals, useTargetsFor } from '../store/selectors'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'
import { defaultLogHour, useUI } from '../store/useUI'
import { t, tn } from '../i18n'
import { usePageSwipe } from '../components/usePageSwipe'
import { DayPill } from './foodlog/DayPill'
import { EntryAvatar, EntryCard } from './foodlog/EntryCard'
import { MacroSummary } from './foodlog/MacroSummary'
import { NextMealCard } from './foodlog/NextMealCard'

const DAY_HOURS = Array.from({ length: 18 }, (_, i) => i + 6) // 06:00 – 23:00
/** Action bar while entries are selected: copy / move (then paste at an hour or another day), delete. */
function SelectionBar({ ids }: { ids: string[] }) {
  const { set, setClipboard, showToast } = useUI.getState()
  const n = ids.length
  const label = tn(n, '{n} entry', '{n} entries')
  const toClipboard = (mode: 'copy' | 'move') => {
    setClipboard({ ids, mode, label })
    set({ selection: null })
    showToast(mode === 'copy' ? t('Copied – tap Paste at an hour (Edit Day → Paste for another day)') : t('Tap Move here at an hour (or another day)'))
  }
  return (
    <div className="fixed inset-x-0 bottom-dock z-30 material-thick material-edge-top" role="toolbar" aria-label={t('Selected entries')}>
      <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-2.5">
        <span className="flex-1 text-sm font-medium tabular-nums">{n ? t('{label} selected', { label }) : t('Tap entries to select')}</span>
        <button className="btn !px-3 !py-2 text-sm" disabled={!n} onClick={() => toClipboard('copy')}>
          <IconCopy width={16} height={16} />
          {t('Copy')}
        </button>
        <button className="btn !px-3 !py-2 text-sm" disabled={!n} onClick={() => toClipboard('move')}>
          <IconMove width={16} height={16} />
          {t('Move')}
        </button>
        <button
          className="btn !px-3 !py-2 text-sm"
          disabled={!n}
          aria-label={t('Delete selected')}
          onClick={() => {
            undoable(t('{name} deleted', { name: label }), () => useStore.getState().deleteFoodLogs(ids))
            set({ selection: null })
          }}
        >
          <IconTrash width={16} height={16} />
        </button>
        <button className="btn !px-3 !py-2 text-sm" onClick={() => set({ selection: null })}>
          {t('Done')}
        </button>
      </div>
    </div>
  )
}

function Badge({ v, l }: { v: number; l: ReactNode }) {
  return (
    <span className="flex items-center gap-1 tabular-nums">
      {fmt0(v)}
      <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-surface-3 text-micro font-bold">{l}</span>
    </span>
  )
}

export function FoodLog() {
  const date = useUI((s) => s.selectedDate)
  const clipboard = useUI((s) => s.clipboard)
  const { selectDate, openDrawer, openSheet, setClipboard } = useUI.getState()
  const { copyFoodLogs, moveFoodLogs } = useStore.getState()
  const days = useStore((s) => s.days)
  const logs = useDayLogs(date)
  const totals = useDayTotals(date)
  const targetsFor = useTargetsFor()
  const [mode, setMode] = useState<'eaten' | 'remaining'>('eaten')
  const picker = useRef<HTMLInputElement>(null)
  const today = todayISO()
  const week = weekOf(date)
  const weekStrip = useRef<HTMLDivElement>(null)
  const weekContent = useRef<HTMLDivElement>(null)
  const dayPage = useRef<HTMLElement>(null)
  const dayContent = useRef<HTMLDivElement>(null)
  const page = (n: number) => {
    const { selectedDate, selectDate } = useUI.getState()
    selectDate(addDays(selectedDate, n))
  }
  usePageSwipe(weekStrip, weekContent, { onPage: (dir) => page(dir * 7) })

  const selection = useUI((s) => s.selection)
  const { drag, handlers, consumeClick } = useEntryDrag((id, hour) => {
    undoable(t('Moved to {time}', { time: hourToTime(hour) }), () => moveFoodLogs([id], date, hourToTime(hour)))
  })
  const dragged = drag ? logs.find((l) => l.id === drag.id) : undefined
  // Swipe across the log (outside entry cards, which have their own swipe actions): previous / next day.
  usePageSwipe(dayPage, dayContent, { onPage: (dir) => page(dir), disabled: selection != null || !!drag, exclude: '[data-entry]' })

  const byHour = useMemo(() => groupByHour(logs), [logs])
  const hours = useMemo(() => [...[...byHour.keys()].filter((h) => h < 6).sort((a, b) => a - b), ...DAY_HOURS], [byHour])
  // Runs of empty hours fold into one row: past hours only (today: before now; future days: none).
  const showAll = useStore((s) => !!s.settings.showAllHours)
  const [opened, setOpened] = useState<{ date: ISODate; hours: number[] }>({ date, hours: [] })
  const nowHour = useCurrentHour()
  const foldBefore = date < today ? 24 : date === today ? nowHour : 0
  const openHours = opened.date === date ? opened.hours : NO_HOURS
  const rows: TimelineRow[] = useMemo(
    () =>
      showAll
        ? hours.map((hour) => ({ kind: 'hour' as const, hour }))
        : collapseEmptyHours(hours, new Set(byHour.keys()), { before: foldBefore, open: new Set(openHours) }),
    [showAll, hours, byHour, foldBefore, openHours],
  )
  const unfold = (more: number[]) => setOpened({ date, hours: [...openHours, ...more] })

  const paste = (hour: number) => {
    if (!clipboard) return
    const { ids, mode } = clipboard
    // One paste ends the clipboard (no lingering "Paste" buttons); undo is offered instead.
    undoable(mode === 'move' ? t('Moved to {time}', { time: hourToTime(hour) }) : t('Pasted at {time}', { time: hourToTime(hour) }), () =>
      mode === 'move' ? moveFoodLogs(ids, date, hourToTime(hour)) : copyFoodLogs(ids, date, hourToTime(hour)),
    )
    setClipboard(null)
  }

  const title = date === today ? t('Today') : date === addDays(today, -1) ? t('Yesterday') : formatDate(date, 'weekday').replace(/[.,]/g, '')

  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto max-w-xl">
          <div className="flex items-center gap-2 px-4 pb-2 pt-4">
            <div className="min-w-0 flex-1">
              <div className="truncate text-micro uppercase tracking-wider text-muted">{formatDate(date, 'long')}</div>
              <h1 className="truncate text-title font-[650] tracking-tight">{title}</h1>
            </div>
            {/* The hidden date input sits next to the button (not inside it: no nested controls). */}
            <span className="relative">
              <button
                className="grid h-11 w-11 place-items-center rounded-full bg-surface-2"
                aria-label={t('Pick date')}
                onClick={() => picker.current?.showPicker?.()}
              >
                <IconCalendar />
              </button>
              <input
                ref={picker}
                type="date"
                value={date}
                onChange={(e) => e.target.value && selectDate(e.target.value)}
                className="pointer-events-none absolute inset-0 opacity-0"
                tabIndex={-1}
                aria-hidden
              />
            </span>
            <button
              className={`grid h-11 w-11 place-items-center rounded-full ${mode === 'remaining' ? 'bg-surface-3 outline-2 outline-highlight' : 'bg-surface-2'}`}
              aria-label={mode === 'eaten' ? t('Show remaining') : t('Show eaten')}
              onClick={() => setMode((m) => (m === 'eaten' ? 'remaining' : 'eaten'))}
            >
              <IconSliders />
            </button>
            <button className="grid h-11 w-11 place-items-center rounded-full bg-surface-2" aria-label={t('Edit day')} onClick={() => openSheet('day')}>
              <IconDots />
            </button>
          </div>
          <div ref={weekStrip} className="px-3 pb-3">
            <div ref={weekContent} className="flex justify-between">
              {week.map((d) => {
                const kcal = days[d]?.calories ?? 0
                return (
                  <DayPill
                    key={d}
                    date={d}
                    selected={d === date}
                    isToday={d === today}
                    fraction={kcal / (targetsFor(d)?.kcal ?? Number.POSITIVE_INFINITY)}
                    onClick={() => selectDate(d)}
                  />
                )
              })}
            </div>
          </div>
          <MacroSummary totals={totals} mode={mode} date={date} />
          <WaterRow date={date} />
        </div>
      </header>

      <main ref={dayPage} className="mx-auto max-w-xl pb-dock-28">
        <div ref={dayContent}>
          {clipboard && (
            <div className="mx-4 mb-2 mt-1 flex items-center justify-between rounded-card border border-dashed border-line px-3 py-2 text-xs text-muted">
              <span className="truncate">
                {clipboard.mode === 'move' ? t('Moving') : t('Clipboard')}: {clipboard.label}
              </span>
              <button className="text-text" onClick={() => setClipboard(null)}>
                {t('Cancel')}
              </button>
            </div>
          )}
          {date === today && !clipboard && selection == null && <NextMealCard date={date} hour={nowHour} />}
          {logs.length === 0 && !clipboard && (
            <div className="mx-4 mb-2 mt-1 rounded-card bg-surface px-4 py-3 text-sm">
              <div className="font-medium">{date === today ? t('Nothing logged yet today') : t('Nothing logged on this day')}</div>
              <div className="text-muted">{t('Tap + next to an hour, or search, scan or add a recipe with the buttons below.')}</div>
            </div>
          )}
          <ol className="relative pl-4 pr-3">
            <span className="absolute bottom-0 left-[46px] top-0 w-px bg-line" aria-hidden />
            {rows.map((r) => {
              if (r.kind === 'gap') {
                // A folded run acts as its first hour for "+", paste and drop.
                const isTarget = drag?.hour === r.from
                return (
                  <li
                    key={`gap-${r.from}`}
                    data-hour={r.from}
                    className={`relative rounded-card py-1.5 transition-colors ${isTarget ? 'bg-surface-2/70 outline outline-2 outline-kcal' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        className="relative rounded-full bg-surface-2 px-3 py-1.5 text-label font-medium tabular-nums opacity-70"
                        aria-label={t('{from} to {to}, empty – show hours', { from: hourToTime(r.from), to: hourToTime(r.to) })}
                        onClick={() => unfold(r.hours)}
                      >
                        {hourToTime(r.from)} – {hourToTime(r.to)}
                      </button>
                      <button
                        className="hit-44 grid h-8 w-8 place-items-center rounded-full bg-surface-2"
                        onClick={() => openDrawer(r.from)}
                        aria-label={t('Log food at {time}', { time: hourToTime(r.from) })}
                      >
                        <IconPlus width={16} height={16} />
                      </button>
                      {clipboard && (
                        <button className="flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1.5 text-xs" onClick={() => paste(r.from)}>
                          <IconPaste width={14} height={14} />
                          {clipboard.mode === 'move' ? t('Move here') : t('Paste')}
                        </button>
                      )}
                      <span className="ml-auto text-label text-muted">{t('empty')}</span>
                    </div>
                  </li>
                )
              }
              const h = r.hour
              const entries = byHour.get(h) ?? []
              const sum = entries.length ? sumNutrients(entries) : null
              const isTarget = drag?.hour === h && drag.fromHour !== h
              return (
                <li
                  key={h}
                  data-hour={h}
                  className={`relative rounded-card py-1.5 transition-colors ${isTarget ? 'bg-surface-2/70 outline outline-2 outline-kcal' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      className="relative rounded-full bg-surface-2 px-3 py-1.5 text-label font-medium tabular-nums"
                      aria-label={entries.length ? t('Hour menu {time}', { time: hourToTime(h) }) : undefined}
                      onClick={() => (entries.length ? useUI.getState().set({ sheet: 'hour', sheetHour: h }) : openDrawer(h))}
                    >
                      {hourToTime(h)}
                    </button>
                    <button
                      className="hit-44 grid h-8 w-8 place-items-center rounded-full bg-surface-2"
                      onClick={() => openDrawer(h)}
                      aria-label={t('Log food at {time}', { time: hourToTime(h) })}
                    >
                      <IconPlus width={16} height={16} />
                    </button>
                    {clipboard && (
                      <button className="flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1.5 text-xs" onClick={() => paste(h)}>
                        <IconPaste width={14} height={14} />
                        {clipboard.mode === 'move' ? t('Move here') : t('Paste')}
                      </button>
                    )}
                    {sum && (
                      <span className="ml-auto flex gap-3 text-label font-semibold">
                        <Badge v={toEnergy(sum.calories) ?? 0} l={<IconFlame width={11} height={11} />} />
                        <Badge v={sum.protein} l={t('P')} />
                        <Badge v={sum.fat} l={t('F')} />
                        <Badge v={sum.carbs} l={t('C')} />
                      </span>
                    )}
                  </div>
                  {entries.length > 0 && (
                    <ul className="mt-2 space-y-2 pl-[52px]">
                      {entries.map((e) => (
                        <EntryCard
                          key={e.id}
                          e={e}
                          dragging={drag?.id === e.id}
                          consumeClick={consumeClick}
                          selecting={selection != null}
                          selected={!!selection?.includes(e.id)}
                          swipeEnabled={selection == null && !drag}
                          dragProps={selection != null ? {} : handlers({ id: e.id, label: e.foodName, hour: h })}
                        />
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ol>
          {!drag && logs.length > 0 && (
            <p className="px-6 pt-4 text-center text-xs text-muted">
              {t('Tip: swipe an entry left to delete or right to copy; press and hold to move it to another hour.')}
            </p>
          )}
        </div>
      </main>

      {/* Floating copy of the dragged entry, following the finger. */}
      {drag && dragged && (
        <div className="pointer-events-none fixed inset-x-0 z-50 px-4" style={{ top: drag.y - 32 }}>
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-card bg-surface-3 px-3 py-3 ring-2 ring-kcal">
            <EntryAvatar e={dragged} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-body font-semibold">{dragged.foodName}</div>
              <div className="text-label text-muted">
                {drag.hour != null && drag.hour !== drag.fromHour ? `→ ${hourToTime(drag.hour)}` : t('Drag to an hour')}
              </div>
            </div>
          </div>
        </div>
      )}

      {selection != null && <SelectionBar ids={selection} />}
      <div className={`fixed inset-x-0 bottom-dock z-20 material-thick material-edge-top ${selection != null ? 'hidden' : ''}`}>
        <div className="mx-auto grid max-w-xl grid-cols-4 gap-3 px-4 py-2.5">
          {(
            [
              [IconChef, t('Recipes'), () => openDrawer(defaultLogHour(), 'recipes')],
              [IconBarcode, t('Barcode'), () => openDrawer(defaultLogHour(), 'scan')],
              [IconScale, t('Weight'), () => useUI.getState().openWeight()],
              [IconSearch, t('Search'), () => openDrawer(defaultLogHour(), 'search')],
            ] as const
          ).map(([Icon, label, onClick]) => (
            <button key={label} onClick={onClick} aria-label={label} className="pressable grid h-12 place-items-center rounded-full bg-surface-2">
              <Icon />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Water (optional, More → Water): the day's ml against the goal, +250 / −250. Neutral colours. */
function WaterRow({ date }: { date: ISODate }) {
  const enabled = useStore((s) => s.settings.waterEnabled)
  const goal = useStore((s) => s.settings.waterGoalMl) ?? DEFAULT_WATER_GOAL_ML
  const ml = useStore((s) => s.days[date]?.waterMl)
  if (!enabled) return null
  const change = (delta: number) => useStore.getState().logDay(date, { waterMl: addWater(ml, delta) })
  return (
    <div className="flex items-center gap-2 px-4 pb-3" data-testid="water-row">
      <span className="text-label font-semibold tabular-nums">
        {t('Water')} {fmt0(ml ?? 0)}
        <span className="font-normal text-muted"> / {fmt0(goal)} ml</span>
      </span>
      <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-tdee" style={{ width: `${waterFraction(ml, goal) * 100}%` }} />
      </div>
      <button
        className="rounded-full bg-surface-2 px-2.5 py-1 text-xs"
        disabled={!ml}
        onClick={() => change(-WATER_STEP_ML)}
        aria-label={t('Remove {n} ml water', { n: WATER_STEP_ML })}
      >
        −
      </button>
      <button
        className="rounded-full bg-surface-2 px-2.5 py-1 text-xs"
        onClick={() => change(WATER_STEP_ML)}
        aria-label={t('Add {n} ml water', { n: WATER_STEP_ML })}
      >
        +{WATER_STEP_ML}
      </button>
    </div>
  )
}
