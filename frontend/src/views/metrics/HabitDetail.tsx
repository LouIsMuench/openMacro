import { useMemo, useState } from 'react'
import { t, type TKey } from '../../i18n'
import { IconChevronLeft, IconChevronRight } from '../../components/icons'
import { hasValidCalories } from '../../lib/cleaning'
import { todayISO } from '../../lib/dates'
import { eu, fmtE, formatDate, fmtW, wu } from '../../lib/format'
import { currentStreak, monthGrid, yearGrid } from '../../lib/metrics'
import type { DayLog, ISODate } from '../../lib/types'
import { useStore } from '../../store/useStore'
import { Screen } from '../Details'
import { Legend } from './shared'

const HABITS = {
  weighins: { title: 'Weigh-In', color: 'var(--color-carbs)', has: (d?: DayLog) => d?.scaleWeight != null },
  logging: { title: 'Food Logging', color: 'var(--color-kcal)', has: (d?: DayLog) => !!d && hasValidCalories(d) },
} as const satisfies Record<string, { title: TKey; color: string; has(d?: DayLog): boolean }>

/** Weigh-in / food-logging habit: today, streak, a month calendar and a heatmap per year. */
export function HabitDetail({ kind }: { kind: keyof typeof HABITS }) {
  const days = useStore((st) => st.days)
  const today = todayISO()
  const h = HABITS[kind]
  const tracked = (d: ISODate) => h.has(days[d])
  const [ym, setYm] = useState<[number, number]>([Number(today.slice(0, 4)), Number(today.slice(5, 7))])
  const [year, month] = ym
  const shift = (n: number) => {
    const m = month - 1 + n
    setYm([year + Math.floor(m / 12), (((m % 12) + 12) % 12) + 1])
  }
  const years = useMemo(() => {
    const ys = new Set(
      Object.keys(days)
        .filter((d) => h.has(days[d]))
        .map((d) => Number(d.slice(0, 4))),
    )
    ys.add(Number(today.slice(0, 4)))
    return [...ys].sort((a, b) => b - a)
  }, [days, h, today])
  const todayDay = days[today]
  const todayValue =
    kind === 'weighins' ? (todayDay?.scaleWeight != null ? fmtW(todayDay.scaleWeight) : '–') : todayDay?.calories != null ? fmtE(todayDay.calories) : '–'
  const monthName = (m: number) => formatDate(`2026-${String(m).padStart(2, '0')}-15`, 'month').replace(/\s*\d{4}$/, '')
  const weekdayNames = monthGrid(2026, 11)[1].map((c) => formatDate(c.date, 'dayName'))

  return (
    <Screen title={t(h.title)}>
      <div className="grid grid-cols-2 px-5 pb-3">
        <div>
          <div className="text-[15px] text-muted">{t('Today')}</div>
          <div className="text-[34px] font-semibold leading-tight tabular-nums">
            {todayValue}
            <span className="ml-1 text-base font-normal">{kind === 'weighins' ? wu() : eu()}</span>
          </div>
        </div>
        <div>
          <div className="text-[15px] text-muted">{t('Streak')}</div>
          <div className="text-[34px] font-semibold leading-tight tabular-nums" data-testid="habit-streak">
            {currentStreak(tracked, today)}
            <span className="ml-1 text-base font-normal">{t('days')}</span>
          </div>
        </div>
      </div>
      <div className="mx-4 grid grid-cols-7 gap-y-2 text-center" data-testid="habit-month">
        {monthGrid(year, month)
          .flat()
          .map((c) => {
            const on = tracked(c.date)
            return (
              <div key={c.date} className="grid place-items-center">
                {c.outside ? (
                  <span className="grid h-11 w-11 place-items-center text-[15px] text-muted">{Number(c.date.slice(8))}</span>
                ) : (
                  <span
                    className={`relative grid h-11 w-11 place-items-center rounded-full text-[15px] tabular-nums ${c.date > today ? 'text-muted' : ''}`}
                    style={{ boxShadow: `inset 0 0 0 2.5px ${on ? h.color : 'var(--color-surface-3)'}` }}
                    role="img"
                    aria-label={`${formatDate(c.date, 'medium')}: ${on ? t('Tracked') : t('Untracked')}`}
                  >
                    {Number(c.date.slice(8))}
                    {c.date === today && <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-text" />}
                  </span>
                )}
              </div>
            )
          })}
        {weekdayNames.map((n) => (
          <span key={n} className="text-sm text-muted">
            {n}
          </span>
        ))}
      </div>
      <div className="mx-4 mt-3 flex gap-2">
        <div className="flex rounded-full bg-surface-2">
          <button className="rounded-full px-3 py-2" onClick={() => shift(-1)} aria-label={t('Previous month')}>
            <IconChevronLeft width={20} height={20} />
          </button>
          <button className="rounded-full px-3 py-2" onClick={() => shift(1)} aria-label={t('Next month')}>
            <IconChevronRight width={20} height={20} />
          </button>
        </div>
        <select className="field !w-auto flex-1 !rounded-full" aria-label={t('Month')} value={month} onChange={(e) => setYm([year, Number(e.target.value)])}>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i + 1}>
              {monthName(i + 1)}
            </option>
          ))}
        </select>
        <select className="field !w-auto !rounded-full" aria-label={t('Year')} value={year} onChange={(e) => setYm([Number(e.target.value), month])}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <Legend
        items={[
          [<span key="t" className="h-3.5 w-3.5 rounded-full" style={{ boxShadow: `inset 0 0 0 2px ${h.color}` }} />, t('Tracked')],
          [<span key="u" className="h-3.5 w-3.5 rounded-full" style={{ boxShadow: 'inset 0 0 0 2px var(--color-surface-3)' }} />, t('Untracked')],
        ]}
      />
      <div className="mt-6 space-y-6">
        {years.map((y) => (
          <div key={y}>
            <h3 className="mb-2 px-5 text-xl font-semibold">{y}</h3>
            <div className="mx-4 rounded-2xl bg-surface p-3">
              <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${yearGrid(y).length}, minmax(0, 1fr))` }}>
                {yearGrid(y).map((col, i) => (
                  <div key={i} className="flex flex-col gap-[2px]">
                    {col.map((d, k) => (
                      <span
                        key={k}
                        className="aspect-square w-full rounded-[1px]"
                        style={{ background: d == null ? 'transparent' : tracked(d) ? h.color : 'var(--color-surface-3)' }}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-muted">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i}>{formatDate(`${y}-${String(i + 1).padStart(2, '0')}-15`, 'month').slice(0, 3)}</span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Screen>
  )
}

export const WeighInHabit = () => <HabitDetail kind="weighins" />
export const LoggingHabit = () => <HabitDetail kind="logging" />
