import { useMemo, useRef, useState, type ReactNode } from 'react'
import { collapseEmptyHours, type TimelineRow } from '../lib/timeline'
import { useCurrentHour } from '../store/clock'

const NO_HOURS: number[] = []
import { logSuggestion, logUsualMeal, mealTitle, useUsualMeal } from '../store/usualMeal'
import { RollingNumber } from '../components/RollingNumber'
import {
  IconBarcode,
  IconCalendar,
  IconCheck,
  IconChef,
  IconCopy,
  IconDots,
  IconFlame,
  IconMove,
  IconPaste,
  IconPencil,
  IconPlus,
  IconScale,
  IconSearch,
  IconSliders,
  IconClose,
  IconTrash,
} from '../components/icons'
import { addDays, todayISO } from '../lib/dates'
import { entryGrams, formatEntryAmount, groupByHour, hourToTime, isGramEditable, portionLabel, sumNutrients, type MacroTotals } from '../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, formatDate, isoToLocalDate, toEnergy } from '../lib/format'
import { addWater, DEFAULT_WATER_GOAL_ML, WATER_STEP_ML, waterFraction } from '../lib/water'
import { weekOf } from '../lib/insights'
import { useEntryDrag } from '../components/useEntryDrag'
import { useSwipe } from '../components/useSwipe'
import { macroProgress } from '../lib/progress'
import type { FoodLogEntry, ISODate } from '../lib/types'
import { useDayLogs, useDayTargets, useDayTotals, useTargetsFor } from '../store/selectors'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'
import { defaultLogHour, useUI } from '../store/useUI'
import { t, tn } from '../i18n'
import { usePageSwipe } from '../components/usePageSwipe'

const DAY_HOURS = Array.from({ length: 18 }, (_, i) => i + 6) // 06:00 – 23:00
/** Compact numbers without thousands separator, like the reference header ("1722 / 1514"). */
const plain = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n)))
/** Same, for energy in the chosen unit (kcal / kJ). */
const plainE = (kcal: number | null | undefined) => plain(toEnergy(kcal))

/** Pill outline that fills clockwise with the day's calorie progress (neutral colour, also when over). */
function DayPill({ date, selected, fraction, isToday, onClick }: { date: ISODate; selected: boolean; fraction: number; isToday: boolean; onClick(): void }) {
  const d = isoToLocalDate(date)
  return (
    <button
      onClick={onClick}
      className="relative flex h-[66px] w-[42px] shrink-0 flex-col items-center justify-center"
      aria-pressed={selected}
      data-date={date}
    >
      <svg className="absolute inset-0" width="42" height="66" viewBox="0 0 42 66" aria-hidden>
        <rect
          x="2"
          y="2"
          width="38"
          height="62"
          rx="19"
          fill={selected ? 'var(--color-surface-3)' : 'none'}
          stroke="var(--color-surface-3)"
          strokeWidth="2.5"
        />
        {fraction > 0 && (
          <rect
            x="2"
            y="2"
            width="38"
            height="62"
            rx="19"
            fill="none"
            stroke="var(--color-kcal)"
            strokeWidth="2.5"
            pathLength={100}
            strokeDasharray={`${Math.min(1, fraction) * 100} 100`}
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className="relative text-lg font-semibold leading-none">{d.getDate()}</span>
      <span className="relative mt-1 text-[11px] text-muted">{formatDate(date, 'dayName').slice(0, 2)}</span>
      {isToday && <span className="relative mt-0.5 h-1 w-1 rounded-full bg-text" />}
      {/* Full date for screen readers; the visible day number stays part of the name. */}
      <span className="sr-only">
        {formatDate(date, 'weekdayYear')}
        {isToday ? `, ${t('Today')}` : ''}
      </span>
    </button>
  )
}

function MacroSummary({ totals, mode, date }: { totals: MacroTotals; mode: 'eaten' | 'remaining'; date: ISODate }) {
  const targets = useDayTargets(date)
  const items = [
    { key: 'calories', label: <IconFlame width={14} height={14} />, target: targets?.kcal, color: 'bg-kcal' },
    { key: 'protein', label: t('P'), target: targets?.proteinG, color: 'bg-protein' },
    { key: 'fat', label: t('F'), target: targets?.fatG, color: 'bg-fat' },
    { key: 'carbs', label: t('C'), target: targets?.carbsG, color: 'bg-carbs' },
  ] as const
  return (
    <div className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-3 px-4 pb-3">
      {items.map(({ key, label, target, color }) => {
        const p = macroProgress(totals[key], target ?? 0)
        return (
          <div key={key} className="min-w-0">
            <div className="flex items-center gap-1 text-[13px] font-semibold tabular-nums">
              <span className="text-muted">{label}</span>
              {mode === 'eaten' ? (
                <span className="truncate">
                  <RollingNumber value={totals[key]} format={key === 'calories' ? plainE : plain} />
                  <span className="font-normal text-muted"> / {key === 'calories' ? plainE(target) : plain(target)}</span>
                </span>
              ) : (
                <span className="truncate">
                  <RollingNumber value={p.over > 0 ? -p.over : p.remaining} format={key === 'calories' ? plainE : plain} />
                  <span className="font-normal text-muted"> {t('left')}</span>
                </span>
              )}
            </div>
            <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-surface-3">
              <div className={`h-full rounded-full ${color}`} style={{ width: `${p.fraction * 100}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Avatar tinted by the entry's dominant macro (by calories). */
function EntryAvatar({ e }: { e: FoodLogEntry }) {
  const p = 4 * (e.protein ?? 0),
    c = 4 * (e.carbs ?? 0),
    f = 9 * (e.fat ?? 0)
  const color = p >= c && p >= f ? 'var(--color-protein)' : c >= f ? 'var(--color-carbs)' : 'var(--color-fat)'
  return (
    <span
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-base font-bold"
      style={{ background: `color-mix(in srgb, ${color} 22%, transparent)`, color }}
    >
      {e.foodName.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

function MacroLine({ n }: { n: Pick<FoodLogEntry, 'calories' | 'protein' | 'fat' | 'carbs'> }) {
  return (
    <span className="tabular-nums">
      {fmtE(n.calories)}
      <IconFlame width={11} height={11} className="mb-0.5 inline" /> {fmt0(n.protein)}
      {t('P')} {fmt0(n.fat)}
      {t('F')} {fmt0(n.carbs)}
      {t('C')}
    </span>
  )
}

function EntryCard({
  e,
  dragging,
  dragProps,
  consumeClick,
  selecting,
  selected,
  swipeEnabled,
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
    <li className="relative overflow-hidden rounded-2xl" data-entry>
      {swipe.direction && (
        <div
          aria-hidden
          className={`absolute inset-0 flex items-center rounded-2xl bg-surface-3 px-5 text-sm font-medium ${swipe.direction === 'left' ? 'justify-end' : 'justify-start'}`}
        >
          {swipe.direction === 'left' ? (
            <span className="flex items-center gap-2">
              <IconTrash width={18} height={18} />
              {t('Delete')}
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <IconCopy width={18} height={18} />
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
        className={`relative flex touch-pan-y select-none items-center gap-3 rounded-2xl px-3 py-3 [-webkit-touch-callout:none] ${selected ? 'bg-surface-3 ring-2 ring-text' : 'bg-surface'} ${dragging ? 'opacity-30' : ''}`}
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
            <span className={`grid h-10 w-10 place-items-center rounded-full border-2 ${selected ? 'border-text bg-text text-bg' : 'border-line'}`}>
              {selected && <IconCheck width={18} height={18} />}
            </span>
          ) : (
            <EntryAvatar e={e} />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{e.foodName}</div>
          <div className="truncate text-[13px] text-muted">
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
    <div
      className="fixed inset-x-0 bottom-[calc(65px+env(safe-area-inset-bottom))] z-30 material-thick material-edge-top"
      role="toolbar"
      aria-label={t('Selected entries')}
    >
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
      <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-surface-3 text-[10px] font-bold">{l}</span>
    </span>
  )
}

/** "Now · usual at this time": the meal you usually have this hour, logged with one tap; alternatives as chips. */
function NextMealCard({ date, hour }: { date: ISODate; hour: number }) {
  const meal = useUsualMeal(date, [hour])
  const dismissed = useUI((s) => s.nextMealDismissed === `${date}-${hour}`)
  if (!meal || dismissed) return null
  const time = hourToTime(hour)
  return (
    <section className="mx-4 mb-3 mt-1 rounded-2xl bg-surface-2 p-4" aria-label={t('Usual at this time')} data-testid="next-meal">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Now {time} · usual at this time', { time })}</span>
        <button
          className="hit-44 -mr-1 grid h-7 w-7 place-items-center rounded-full text-muted"
          aria-label={t('Hide for now')}
          onClick={() => useUI.getState().set({ nextMealDismissed: `${date}-${hour}` })}
        >
          <IconClose width={16} height={16} />
        </button>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-semibold">{mealTitle(meal)}</div>
          <div className="truncate text-[13px] text-muted tabular-nums">
            {fmtE(meal.totals.calories)} {eu()} · {fmt0(meal.totals.protein)} {t('P')} · {fmt0(meal.totals.fat)} {t('F')} · {fmt0(meal.totals.carbs)} {t('C')} ·{' '}
            {t('{n}× in {d} days', { n: meal.days, d: meal.window })}
          </div>
        </div>
        <button className="btn btn-primary !rounded-full !px-4 !py-2.5 text-sm" onClick={() => logUsualMeal(meal, date)}>
          {t('Log')}
        </button>
      </div>
      {meal.alternatives.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {meal.alternatives.map((s) => (
            <button key={s.food.id} className="rounded-full bg-surface-3 px-3 py-2 text-[13px]" onClick={() => logSuggestion(s, date, hour)}>
              {s.food.name} {fmt1(s.qty)} {s.portion.label === 'g' ? 'g' : portionLabel(s.portion.label)}
            </button>
          ))}
        </div>
      )}
    </section>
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

  const title = date === today ? t('TODAY') : date === addDays(today, -1) ? t('YESTERDAY') : formatDate(date, 'weekday').replace(/[.,]/g, '').toUpperCase()

  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto max-w-xl">
          <div className="flex items-center gap-2 px-4 pb-2 pt-4">
            <h1 className="flex-1 text-[28px] font-black tracking-tight">{title}</h1>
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
              className={`grid h-11 w-11 place-items-center rounded-full ${mode === 'remaining' ? 'bg-text text-bg' : 'bg-surface-2'}`}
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

      <main ref={dayPage} className="mx-auto max-w-xl pb-44">
        <div ref={dayContent}>
          {clipboard && (
            <div className="mx-4 mb-2 mt-1 flex items-center justify-between rounded-2xl border border-dashed border-line px-3 py-2 text-xs text-muted">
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
            <div className="mx-4 mb-2 mt-1 rounded-2xl bg-surface px-4 py-3 text-sm">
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
                    className={`relative rounded-2xl py-1.5 transition-colors ${isTarget ? 'bg-surface-2/70 outline outline-2 outline-kcal' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        className="relative rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-medium tabular-nums opacity-70"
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
                      <span className="ml-auto text-[13px] text-muted">{t('empty')}</span>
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
                  className={`relative rounded-2xl py-1.5 transition-colors ${isTarget ? 'bg-surface-2/70 outline outline-2 outline-kcal' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      className="relative rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-medium tabular-nums"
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
                      <span className="ml-auto flex gap-3 text-[13px] font-semibold">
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
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-surface-3 px-3 py-3 ring-2 ring-kcal">
            <EntryAvatar e={dragged} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{dragged.foodName}</div>
              <div className="text-[13px] text-muted">
                {drag.hour != null && drag.hour !== drag.fromHour ? `→ ${hourToTime(drag.hour)}` : t('Drag to an hour')}
              </div>
            </div>
          </div>
        </div>
      )}

      {selection != null && <SelectionBar ids={selection} />}
      <div
        className={`fixed inset-x-0 bottom-[calc(65px+env(safe-area-inset-bottom))] z-20 material-thick material-edge-top ${selection != null ? 'hidden' : ''}`}
      >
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
      <span className="text-[13px] font-semibold tabular-nums">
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
