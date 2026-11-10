import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { addDays, todayISO } from '../lib/dates'
import { eu, fmt0, fmtE, formatDate } from '../lib/format'
import { weekOf } from '../lib/insights'
import type { ISODate } from '../lib/types'
import { isoWeekNumber, type MacroKey, type WeekDay, weekSummary } from '../lib/weekSummary'
import { useTargetsFor } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { IconChevron } from './icons'
import { RollingNumber } from './RollingNumber'
import { usePageSwipe } from './usePageSwipe'

/**
 * Bars show up to 120 % of the target; the target mark sits at 1 / 1.2 of the track. The mark is text colour at
 * 75 % with a 1 px edge in the card colour, so it stays visible on the empty track and on the calorie fill.
 */
const SCALE = 1.2
const MACROS: { key: Exclude<MacroKey, 'calories'>; name: () => string; letter: () => string; bg: string; dot: string }[] = [
  { key: 'protein', name: () => t('Protein'), letter: () => t('P'), bg: 'bg-protein', dot: 'bg-protein' },
  { key: 'fat', name: () => t('Fat'), letter: () => t('F'), bg: 'bg-fat', dot: 'bg-fat' },
  { key: 'carbs', name: () => t('Carbs'), letter: () => t('C'), bg: 'bg-carbs', dot: 'bg-carbs' },
]

/**
 * Bar fill as a transform. Before `grown` (first frame, and right after a week change) it is 0 with no transition,
 * so the bar then grows from the left; afterwards changes glide from the current value. `delay` staggers the rows.
 */
const fill = (value: number, grown: boolean, delay = 0): CSSProperties =>
  grown
    ? { transform: `scaleX(${value})`, transition: `transform var(--motion-base) var(--ease-spring) ${delay}ms` }
    : { transform: 'scaleX(0)', transition: 'none' }

const dayName = (d: ISODate) => formatDate(d, 'dayName').replace(/\.$/, '')
const dayNumber = (d: ISODate) => Number(d.slice(8))

/** Fill of a bar as a fraction of its track: against the target (120 % scale) or, without one, against `max`. */
function fraction(day: WeekDay, key: MacroKey, max: number) {
  if (day.target) return Math.min(day.ratio[key], SCALE) / SCALE
  return max > 0 ? Math.min(1, day.eaten[key] / max) : 0
}

function Track({
  value,
  className,
  height,
  mark,
  grown,
  delay,
}: {
  value: number
  className: string
  height: string
  mark: boolean
  grown: boolean
  delay: number
}) {
  return (
    <span className={`relative block ${height}`} aria-hidden>
      <span className="absolute inset-0 overflow-hidden rounded-full bg-track">
        <span className={`block h-full w-full origin-left rounded-full ${className}`} style={fill(value, grown, delay)} />
      </span>
      {mark && (
        <span
          className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-text/75 outline-1 outline-surface"
          style={{ left: `${(1 / SCALE) * 100}%` }}
        />
      )}
    </span>
  )
}

/** Screen reader text of one row, written out in full. */
function rowLabel(day: WeekDay) {
  const date = formatDate(day.date, 'weekday')
  const when = day.isToday ? t('Today, {date}', { date }) : date
  const e = day.eaten
  const tg = day.target
  if (day.isFuture) return tg ? t('{date}: target {target} {unit}.', { date: when, target: fmtE(tg.calories), unit: eu() }) : `${when}.`
  if (!day.hasData) return t('{date}: nothing logged.', { date: when })
  if (!tg) {
    return `${t('{date}: {eaten} {unit} eaten.', { date: when, eaten: fmtE(e.calories), unit: eu() })} ${t('Protein {p} g, fat {f} g, carbs {c} g.', {
      p: fmt0(e.protein),
      f: fmt0(e.fat),
      c: fmt0(e.carbs),
    })}`
  }
  const diff = tg.calories - e.calories
  const head =
    diff >= 0
      ? t('{date}: {eaten} of {target} {unit} eaten, {n} left.', { date: when, eaten: fmtE(e.calories), target: fmtE(tg.calories), unit: eu(), n: fmtE(diff) })
      : t('{date}: {eaten} of {target} {unit} eaten, {n} over.', { date: when, eaten: fmtE(e.calories), target: fmtE(tg.calories), unit: eu(), n: fmtE(-diff) })
  const macros = t('Protein {p} of {pt} g, fat {f} of {ft} g, carbs {c} of {ct} g.', {
    p: fmt0(e.protein),
    pt: fmt0(tg.protein),
    f: fmt0(e.fat),
    ft: fmt0(tg.fat),
    c: fmt0(e.carbs),
    ct: fmt0(tg.carbs),
  })
  return `${head} ${macros}`
}

/** The opened part of a row: eaten / target and what is left per macro, as real text. */
function DayDetail({ day }: { day: WeekDay }) {
  const rows: { key: MacroKey; name: string; dot: string; unit: string; f: (n: number) => string }[] = [
    { key: 'calories', name: t('Calories'), dot: 'bg-kcal', unit: eu(), f: fmtE },
    ...MACROS.map((m) => ({ key: m.key, name: m.name(), dot: m.dot, unit: 'g', f: fmt0 })),
  ]
  return (
    <div className="space-y-1 pb-1 pt-2 text-label tabular-nums">
      {rows.map((r) => {
        const eaten = day.eaten[r.key]
        const target = day.target?.[r.key]
        const rest = target != null ? target - eaten : null
        return (
          <div key={r.key} className="grid grid-cols-[1fr_auto_4.5rem] items-center gap-x-3">
            <span className="flex items-center gap-2">
              <span className={`h-2 w-2 shrink-0 rounded-full ${r.dot}`} aria-hidden />
              {r.name}
            </span>
            <span className="text-right">
              {day.isFuture
                ? target != null
                  ? `${r.f(target)} ${r.unit}`
                  : '–'
                : target != null
                  ? `${r.f(eaten)} / ${r.f(target)} ${r.unit}`
                  : `${r.f(eaten)} ${r.unit}`}
            </span>
            <span className="text-right text-muted">
              {day.isFuture || rest == null ? '' : rest >= 0 ? `${r.f(rest)} ${t('left')}` : t('{n} over', { n: r.f(-rest) })}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/**
 * The week as a list: one row per day (Monday to Sunday) with a calorie bar against the day's target and thin
 * protein / fat / carbs lines below; the chosen day opens to show its numbers. Above it the week's total, a budget
 * bar and the daily averages.
 */
export function WeekList() {
  const today = todayISO()
  const selected = useUI((s) => s.selectedDate)
  const selectDate = useUI((s) => s.selectDate)
  const days = useStore((s) => s.days)
  const targetsFor = useTargetsFor()
  const [mode, setMode] = useState<'eaten' | 'remaining'>('eaten')
  /** The selected row is open unless it was tapped closed. */
  const [closed, setClosed] = useState<ISODate | null>(null)

  const week = weekOf(selected)
  const s = weekSummary(week, days, targetsFor, today)
  const max = (k: MacroKey) => Math.max(0, ...s.days.map((d) => d.eaten[k]))
  const nothing = s.loggedDays === 0
  const todayIdx = s.days.findIndex((d) => d.isToday)

  const shiftWeek = (dir: 1 | -1) => {
    const { selectedDate } = useUI.getState()
    if (dir > 0 && weekOf(selectedDate).includes(todayISO())) return // nothing after the current week
    selectDate(addDays(selectedDate, 7 * dir))
  }

  // Horizontal swipe on the card pages through the weeks (vertical movement stays a scroll).
  const surface = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  usePageSwipe(surface, content, { onPage: shiftWeek })

  // Bars grow from 0 when the card appears and again after every week change.
  const [grownWeek, setGrownWeek] = useState<ISODate | null>(null)
  const grown = grownWeek === week[0]
  const weekStart = week[0]
  useEffect(() => {
    const grow = () => setGrownWeek(weekStart)
    // Two frames so the 0 state is painted first; the timer covers pages where frames don't run (hidden webview).
    const id = requestAnimationFrame(() => requestAnimationFrame(grow))
    const timer = setTimeout(grow, 120)
    return () => {
      cancelAnimationFrame(id)
      clearTimeout(timer)
    }
  }, [weekStart])

  const picker = useRef<HTMLInputElement>(null)
  const tap = (d: ISODate) => {
    if (d === selected && closed !== d) setClosed(d)
    else {
      setClosed(null)
      selectDate(d)
    }
  }

  const number = (day: WeekDay) => {
    if (day.isFuture) return <span className="text-muted">{day.target ? fmtE(day.target.calories) : '–'}</span>
    if (!day.hasData) return <span className="text-muted">–</span>
    if (mode === 'remaining' && day.target) {
      const rest = day.target.calories - day.eaten.calories
      return rest >= 0 ? fmtE(rest) : `+${fmtE(-rest)}`
    }
    return fmtE(day.eaten.calories)
  }

  const weekBtn =
    'sr-only rounded-full px-2 py-1 text-label text-muted focus-visible:not-sr-only focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight pointer-fine:not-sr-only disabled:opacity-30'

  return (
    <section ref={surface} className="overflow-hidden rounded-card bg-surface p-4">
      <div ref={content}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-micro uppercase tracking-wider text-muted">{t('Calendar week {n}', { n: isoWeekNumber(week[0]) })}</div>
            <h3 className="relative">
              <button
                className="flex items-center gap-1.5 text-left text-section font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight"
                onClick={() => picker.current?.showPicker?.()}
              >
                <span>
                  {formatDate(week[0], 'short')} – {formatDate(week[6], 'short')}
                </span>
                <span className="sr-only">{t('Pick date')}</span>
                <IconChevron width={16} height={16} className="rotate-90 text-muted" aria-hidden />
              </button>
              <input
                ref={picker}
                type="date"
                value={selected}
                max={today}
                onChange={(e) => e.target.value && selectDate(e.target.value)}
                className="pointer-events-none absolute inset-0 opacity-0"
                tabIndex={-1}
                aria-hidden
              />
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button className={`${weekBtn} hit-44`} onClick={() => shiftWeek(-1)}>
              {t('Previous week')}
            </button>
            <button className={`${weekBtn} hit-44`} onClick={() => shiftWeek(1)} disabled={s.isCurrentWeek}>
              {t('Next week')}
            </button>
            {!s.isCurrentWeek && (
              <button
                className="pressable hit-44 rounded-full bg-surface-2 px-3 py-1 text-label font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight"
                onClick={() => selectDate(today)}
              >
                {t('Today')}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          {nothing ? (
            <p className="text-label text-muted">{t('Nothing logged this week yet')}</p>
          ) : (
            <div className="flex items-baseline justify-between gap-3">
              <p className="tabular-nums">
                <span className="text-2xl font-semibold">
                  <RollingNumber value={s.eaten.calories} format={fmtE} />
                </span>{' '}
                <span className="text-label text-muted">{s.target ? `/ ${fmtE(s.target.calories)} ${eu()}` : eu()}</span>
              </p>
              {s.average && <p className="text-label text-muted tabular-nums">{t('Ø {n} / day', { n: fmtE(s.average.calories) })}</p>}
            </div>
          )}
          {s.target && (
            <div
              className="relative mt-2 h-1.5"
              role="img"
              aria-label={t('{eaten} of {target} {unit} this week', { eaten: fmtE(s.eaten.calories), target: fmtE(s.target.calories), unit: eu() })}
            >
              <div className="absolute inset-0 overflow-hidden rounded-full bg-track">
                <div
                  className="h-full w-full origin-left rounded-full bg-kcal"
                  style={fill(s.target.calories > 0 ? Math.min(1, s.eaten.calories / s.target.calories) : 0, grown)}
                />
              </div>
              {s.isCurrentWeek && todayIdx >= 0 && (
                <span
                  className="absolute -top-0.5 h-2.5 w-0.5 -translate-x-1/2 rounded-full bg-text/75 outline-1 outline-surface"
                  style={{ left: `${((todayIdx + 1) / 7) * 100}%` }}
                />
              )}
            </div>
          )}
          {s.average && (
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-label tabular-nums">
              {MACROS.map((m) => (
                <span key={m.key} className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${m.dot}`} aria-hidden />
                  <span className="font-medium">{m.letter()}</span>
                  <span>Ø {fmt0(s.average![m.key])} g</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 h-px bg-line" />

        {s.target && (
          <div className="flex justify-end pt-1">
            <button
              className="hit-44 flex items-center gap-1 px-1 py-1 text-micro uppercase tracking-wider text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight"
              aria-pressed={mode === 'remaining'}
              onClick={() => setMode(mode === 'eaten' ? 'remaining' : 'eaten')}
            >
              <span className="sr-only">{mode === 'eaten' ? t('Show remaining') : t('Show eaten')}</span>
              <span aria-hidden>{mode === 'eaten' ? t('eaten') : t('left')}</span>
              <span aria-hidden>⇄</span>
            </button>
          </div>
        )}

        <ol aria-label={t('Days of the week')}>
          {s.days.map((day, i) => {
            const isSelected = day.date === selected
            const open = isSelected && closed !== day.date
            const kcal = fraction(day, 'calories', max('calories'))
            return (
              <li
                key={day.date}
                className={`-mx-2 grid grid-cols-[0.1875rem_3.25rem_1fr_4rem] gap-x-3 px-2 ${isSelected ? 'rounded-control bg-surface-2' : ''}`}
              >
                <button
                  className={`col-span-4 grid min-h-11 grid-cols-subgrid items-center py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight`}
                  onClick={() => tap(day.date)}
                  aria-expanded={open}
                  aria-current={day.isToday ? 'date' : undefined}
                  data-date={day.date}
                >
                  <span className="sr-only">{rowLabel(day)}</span>
                  <span className={`h-full w-full rounded-full ${day.isToday ? 'bg-highlight' : ''}`} aria-hidden />
                  <span className={`text-label ${day.isFuture ? 'text-muted' : ''}`} aria-hidden>
                    {day.isToday ? (
                      <span className="font-semibold text-highlight">{t('Today')}</span>
                    ) : (
                      <>
                        {dayName(day.date)} <span className="text-muted">{dayNumber(day.date)}</span>
                      </>
                    )}
                  </span>
                  {/* Future days: only the graphics are dimmed; their text stays readable (muted, ≥ 4.5 : 1). */}
                  <span className={`block ${day.isFuture ? 'opacity-55' : ''}`} aria-hidden>
                    <Track value={day.isFuture ? 0 : kcal} className="bg-kcal" height="h-2.5" mark={day.target != null} grown={grown} delay={i * 20} />
                    {!day.isFuture && (
                      <span className="mt-1 grid grid-cols-3 gap-1.5">
                        {MACROS.map((m) => (
                          <Track
                            key={m.key}
                            value={fraction(day, m.key, max(m.key))}
                            className={m.bg}
                            height="h-[3px]"
                            mark={false}
                            grown={grown}
                            delay={i * 20}
                          />
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="text-right text-body font-semibold tabular-nums" aria-hidden>
                    {number(day)}
                  </span>
                </button>
                {/* Opens by growing its row track from 0fr to 1fr; closed content is inert. */}
                <div
                  className="col-span-3 col-start-2 grid transition-[grid-template-rows] duration-[var(--motion-base)] ease-[var(--ease-spring)]"
                  style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
                  inert={!open}
                >
                  <div className="min-h-0 overflow-hidden">
                    <DayDetail day={day} />
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
