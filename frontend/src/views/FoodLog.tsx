import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion } from '../components/motion'
import { collapseEmptyHours, foldBefore, type TimelineRow } from '../lib/timeline'
import { useCurrentHour } from '../store/clock'

const NO_HOURS: number[] = []
import { IconCalendar, IconChevron, IconCopy, IconDots, IconMove, IconPaste, IconPlus, IconSliders, IconTrash } from '../components/icons'
import { addDays, todayISO } from '../lib/dates'
import { groupByHour, hourToTime, sumNutrients } from '../lib/foodLog'
import { eu, fmt0, formatDate, toEnergy } from '../lib/format'
import { addWater, DEFAULT_WATER_GOAL_ML, WATER_STEP_ML, waterFraction } from '../lib/water'
import { weekOf } from '../lib/insights'
import { useEntryDrag } from '../components/useEntryDrag'
import type { ISODate } from '../lib/types'
import { useDayLogs, useDayTotals, useTargetsFor } from '../store/selectors'
import { undoable, undoableLog } from '../store/undo'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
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
        <span className="flex-1 text-body font-medium tabular-nums">{n ? t('{label} selected', { label }) : t('Tap entries to select')}</span>
        <button className="btn !px-3 !py-2 text-body" disabled={!n} onClick={() => toClipboard('copy')}>
          <IconCopy width={16} height={16} />
          {t('Copy')}
        </button>
        <button className="btn !px-3 !py-2 text-body" disabled={!n} onClick={() => toClipboard('move')}>
          <IconMove width={16} height={16} />
          {t('Move')}
        </button>
        <button
          className="btn !px-3 !py-2 text-body"
          disabled={!n}
          aria-label={t('Delete selected')}
          onClick={() => {
            undoable(t('{name} deleted', { name: label }), () => useStore.getState().deleteFoodLogs(ids))
            set({ selection: null })
          }}
        >
          <IconTrash width={16} height={16} />
        </button>
        <button className="btn !px-3 !py-2 text-body" onClick={() => set({ selection: null })}>
          {t('Done')}
        </button>
      </div>
    </div>
  )
}

/** An hour's total for one value: the number, then its letter (or unit) in the value's colour. */
function Badge({ v, l, color }: { v: number; l: ReactNode; color: string }) {
  return (
    <span className="tabular-nums">
      {fmt0(v)}
      <span className={`ml-0.5 ${color}`}>{l}</span>
    </span>
  )
}

/**
 * One hour row on the timeline: the time as text in the first column, a dot on the guide line in the second, and the
 * row's content (+, paste, totals, entries) in the third. The guide line runs through every row at full height.
 */
const ROW = 'relative grid grid-cols-[2.75rem_0.375rem_minmax(0,1fr)] items-center gap-x-2 rounded-card py-1.5 transition-colors'
function Guide({ filled }: { filled: boolean }) {
  return (
    <>
      {/* Centre of the second column: time column + column gap + half the dot column. */}
      <span
        className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-line"
        style={{ left: 'calc(2.75rem + 0.5rem + 0.1875rem)' }}
        aria-hidden
      />
      <span className={`relative col-start-2 row-start-1 h-1.5 w-1.5 rounded-full ${filled ? 'bg-muted' : 'bg-line'}`} aria-hidden />
    </>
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
  // Empty past hours fold into one greyed row each run (today: up to 2 hours before now; past days: all; future: none).
  const showAll = useStore((s) => !!s.settings.showAllHours)
  const [opened, setOpened] = useState<{ date: ISODate; hours: number[] }>({ date, hours: [] })
  const nowHour = useCurrentHour()
  const before = foldBefore(date, today, nowHour)
  const openHours = opened.date === date ? opened.hours : NO_HOURS
  const rows: TimelineRow[] = useMemo(
    () =>
      showAll
        ? hours.map((hour) => ({ kind: 'hour' as const, hour }))
        : collapseEmptyHours(hours, new Set(byHour.keys()), { before, minRun: 1, open: new Set(openHours) }),
    [showAll, hours, byHour, before, openHours],
  )
  const unfold = (more: number[]) => setOpened({ date, hours: [...openHours, ...more] })

  // After logging ([E-11]): open the hour if it is folded, bring it to the middle, highlight the new entries briefly.
  const justLogged = useUI((s) => s.justLogged)
  const fresh = useMemo(() => new Set(justLogged?.ids ?? []), [justLogged])
  const unfoldRef = useRef(unfold)
  unfoldRef.current = unfold
  useEffect(() => {
    if (!justLogged) return
    unfoldRef.current([justLogged.hour])
    // A timer, not an animation frame: it runs after the hour has been unfolded and the logger has let go of the
    // page scroll, and also in a background tab.
    const scroll = setTimeout(() => {
      document.querySelector(`li[data-hour="${justLogged.hour}"]`)?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    }, 80)
    const done = setTimeout(() => useUI.getState().set({ justLogged: null }), 1500)
    return () => {
      clearTimeout(scroll)
      clearTimeout(done)
    }
  }, [justLogged])

  const paste = (hour: number) => {
    if (!clipboard) return
    const { ids, mode } = clipboard
    // One paste ends the clipboard (no lingering "Paste" buttons); undo is offered instead.
    undoableLog(
      mode === 'move' ? t('Moved to {time}', { time: hourToTime(hour) }) : t('Pasted at {time}', { time: hourToTime(hour) }),
      hour,
      () => (mode === 'move' ? moveFoodLogs(ids, date, hourToTime(hour)) : copyFoodLogs(ids, date, hourToTime(hour))),
      mode === 'move' ? ids : undefined,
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
              className={`grid h-11 w-11 place-items-center rounded-full ${mode === 'remaining' ? 'chip-selected' : 'bg-surface-2'}`}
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

      <main ref={dayPage} className="mx-auto max-w-xl pb-dock-12">
        <div ref={dayContent}>
          {clipboard && (
            <div className="mx-4 mb-2 mt-1 flex items-center justify-between rounded-card border border-dashed border-line px-3 py-2 text-label text-muted">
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
            <div className="mx-4 mb-2 mt-1 rounded-card bg-surface px-4 py-3 text-body">
              <div className="font-medium">{date === today ? t('Nothing logged yet today') : t('Nothing logged on this day')}</div>
              <div className="text-muted">{t('Tap + to log your first food.')}</div>
            </div>
          )}
          <ol className="relative pl-4 pr-3">
            {rows.map((r) => {
              if (r.kind === 'gap') {
                // A folded run acts as its first hour for "+", paste and drop.
                const isTarget = drag?.hour === r.from
                return (
                  <li key={`gap-${r.from}`} data-hour={r.from} className={`${ROW} !py-0.5 ${isTarget ? 'bg-surface-2/70 outline-2 outline-focus' : ''}`}>
                    <Guide filled={false} />
                    <button
                      className="hit-44 col-span-3 col-start-1 row-start-1 flex items-center gap-2 text-left text-label tabular-nums text-muted opacity-60"
                      aria-label={t('{from} to {to}, empty – show hours', { from: hourToTime(r.from), to: hourToTime(r.to) })}
                      aria-expanded={false}
                      onClick={() => unfold(r.hours)}
                    >
                      <span className="w-11 shrink-0">{hourToTime(r.from)}</span>
                      <span className="w-1.5 shrink-0" />
                      <span className="flex-1">
                        {r.to > r.from ? `– ${hourToTime(r.to)} · ` : ''}
                        {t('empty')}
                      </span>
                      <IconChevron width={16} height={16} className="rotate-90" aria-hidden />
                    </button>
                    {clipboard && (
                      <button
                        className="relative z-10 col-start-3 row-start-1 mr-6 flex items-center gap-1 justify-self-end rounded-full bg-surface-2 px-2.5 py-1 text-label"
                        onClick={() => paste(r.from)}
                      >
                        <IconPaste width={16} height={16} />
                        {clipboard.mode === 'move' ? t('Move here') : t('Paste')}
                      </button>
                    )}
                  </li>
                )
              }
              const h = r.hour
              const entries = byHour.get(h) ?? []
              const sum = entries.length ? sumNutrients(entries) : null
              const isTarget = drag?.hour === h && drag.fromHour !== h
              // An opened past hour without entries stays slightly greyed: it is history, not planning space.
              const faded = !entries.length && h < before && !showAll
              return (
                <li key={h} data-hour={h} className={`${ROW} ${isTarget ? 'bg-surface-2/70 outline-2 outline-focus' : ''} ${faded ? 'opacity-60' : ''}`}>
                  <button
                    className="hit-44 w-11 text-left text-label tabular-nums text-muted"
                    aria-label={entries.length ? t('Hour menu {time}', { time: hourToTime(h) }) : undefined}
                    onClick={() => (entries.length ? useUI.getState().set({ sheet: 'hour', sheetHour: h }) : openDrawer(h))}
                  >
                    {hourToTime(h)}
                  </button>
                  <Guide filled={entries.length > 0} />
                  <div className="col-start-3 flex items-center gap-2">
                    <button
                      className="hit-44 grid h-8 w-8 place-items-center rounded-control bg-surface-2"
                      onClick={() => openDrawer(h)}
                      aria-label={t('Log food at {time}', { time: hourToTime(h) })}
                    >
                      <IconPlus width={16} height={16} />
                    </button>
                    {clipboard && (
                      <button className="flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1.5 text-label" onClick={() => paste(h)}>
                        <IconPaste width={16} height={16} />
                        {clipboard.mode === 'move' ? t('Move here') : t('Paste')}
                      </button>
                    )}
                    {sum && (
                      <span className="ml-auto flex gap-3 text-label font-semibold">
                        <Badge v={toEnergy(sum.calories) ?? 0} l={eu()} color="text-kcal" />
                        <Badge v={sum.protein} l={t('P')} color="text-protein" />
                        <Badge v={sum.fat} l={t('F')} color="text-fat" />
                        <Badge v={sum.carbs} l={t('C')} color="text-carbs" />
                      </span>
                    )}
                  </div>
                  {entries.length > 0 && (
                    <ul className="col-start-3 mt-2 space-y-2">
                      {entries.map((e) => (
                        <EntryCard
                          key={e.id}
                          e={e}
                          dragging={drag?.id === e.id}
                          consumeClick={consumeClick}
                          selecting={selection != null}
                          selected={!!selection?.includes(e.id)}
                          swipeEnabled={selection == null && !drag}
                          fresh={fresh.has(e.id)}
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
            <p className="px-6 pt-4 text-center text-label text-muted">
              {t('Tip: swipe an entry left to delete or right to copy; press and hold to move it to another hour.')}
            </p>
          )}
        </div>
      </main>

      {/* Floating copy of the dragged entry, following the finger. */}
      {drag && dragged && (
        <div className="pointer-events-none fixed inset-x-0 z-50 px-4" style={{ top: drag.y - 32 }}>
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-card bg-surface-3 px-3 py-3 outline-2 outline-focus">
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
        <div className="h-full rounded-full bg-text/60" style={{ width: `${waterFraction(ml, goal) * 100}%` }} />
      </div>
      <button
        className="rounded-full bg-surface-2 px-2.5 py-1 text-label"
        disabled={!ml}
        onClick={() => change(-WATER_STEP_ML)}
        aria-label={t('Remove {n} ml water', { n: WATER_STEP_ML })}
      >
        −
      </button>
      <button
        className="rounded-full bg-surface-2 px-2.5 py-1 text-label"
        onClick={() => change(WATER_STEP_ML)}
        aria-label={t('Add {n} ml water', { n: WATER_STEP_ML })}
      >
        +{WATER_STEP_ML}
      </button>
    </div>
  )
}
