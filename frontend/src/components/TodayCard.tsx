import type { ReactNode } from 'react'
import { t, tn } from '../i18n'
import { todayISO } from '../lib/dates'
import { hourToTime } from '../lib/foodLog'
import { eu, fmt0, fmtE, formatDayLabel, fmtW } from '../lib/format'
import { daysUntilCheckIn } from '../lib/insights'
import { nextActions } from '../lib/nextActions'
import { macroProgress } from '../lib/progress'
import { useDayTargets, useDayTotals } from '../store/selectors'
import { logUsualMeal, mealTitle, useUsualMeal } from '../store/usualMeal'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { useCurrentHour } from '../store/clock'
import { IconCalendar, IconPlus, IconScale } from './icons'
import { RollingNumber } from './RollingNumber'

const MACROS = [
  ['protein', 'Protein', 'proteinG', 'var(--color-protein)'],
  ['fat', 'Fat', 'fatG', 'var(--color-fat)'],
  ['carbs', 'Carbs', 'carbsG', 'var(--color-carbs)'],
] as const

/** Dashboard top: what is left today, at a glance. Tapping opens today's food log. */
export function TodayCard() {
  const today = todayISO()
  const totals = useDayTotals(today)
  const targets = useDayTargets(today)
  if (!targets) return null
  const kcal = macroProgress(totals.calories, targets.kcal)
  const open = () => {
    const ui = useUI.getState()
    ui.selectDate(today)
    ui.setView('foodlog')
  }
  return (
    <button onClick={open} className="mt-3 block w-full rounded-2xl bg-surface p-4 text-left active:bg-surface-2" data-testid="today-card">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-sm text-muted">{kcal.over > 0 ? t('Over today') : t('Left today')}</div>
          <div className="text-[40px] font-extrabold leading-none tracking-tight tabular-nums">
            <RollingNumber value={kcal.over > 0 ? kcal.over : kcal.remaining} format={fmtE} />
            <span className="ml-1 text-base font-medium text-muted">{eu()}</span>
          </div>
        </div>
        <span className="text-sm text-muted tabular-nums">
          {fmtE(totals.calories)} / {fmtE(targets.kcal)}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-kcal" style={{ width: `${kcal.fraction * 100}%` }} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {MACROS.map(([key, label, target, color]) => {
          const p = macroProgress(totals[key], targets[target])
          return (
            <div key={key}>
              <div className="text-xs text-muted">{t(label)}</div>
              <div className="text-[15px] font-semibold tabular-nums">
                {p.over > 0 ? t('{n} g over', { n: fmt0(p.over) }) : t('{n} g left', { n: fmt0(p.remaining) })}
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full" style={{ width: `${p.fraction * 100}%`, background: color }} />
              </div>
            </div>
          )
        })}
      </div>
    </button>
  )
}

function Row({ icon, title, sub, action }: { icon: ReactNode; title: string; sub: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-[15px] font-bold">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{title}</div>
        <div className="truncate text-[13px] text-muted">{sub}</div>
      </div>
      {action}
    </div>
  )
}

/** "Up next": weigh in, the usual meal, the check-in — each one tap. */
export function NextActions() {
  const today = todayISO()
  const days = useStore((s) => s.days)
  const stored = useStore((s) => s.targets)
  const now = useCurrentHour()
  const meal = useUsualMeal(
    today,
    [now, now + 1, now + 2].filter((h) => h <= 23),
  )
  const actions = nextActions({ days, today, meal, checkInDaysLeft: stored ? daysUntilCheckIn(stored.setOn, today) : null })
  if (!actions.length) return null
  const { openWeight, openSheet } = useUI.getState()
  return (
    <>
      <h2 className="mx-1 mb-2 mt-6 text-[22px] font-semibold">{t('Up next')}</h2>
      <section className="divide-y divide-line rounded-2xl bg-surface" data-testid="next-actions">
        {actions.map((a) => {
          if (a.kind === 'weigh')
            return (
              <Row
                key="weigh"
                icon={<IconScale width={20} height={20} />}
                title={t('Not weighed in today')}
                sub={a.last ? t('Last {kg} {wu} · {day}', { kg: fmtW(a.last.kg), day: formatDayLabel(a.last.date, today) }) : ''}
                action={
                  <button className="btn btn-primary !rounded-full !px-4 !py-2.5 text-sm" onClick={() => openWeight()}>
                    {t('Log weight')}
                  </button>
                }
              />
            )
          if (a.kind === 'meal')
            return (
              <Row
                key="meal"
                icon={<span className="text-xs tabular-nums">{hourToTime(a.meal.hour).slice(0, 2)}</span>}
                title={t('As usual at {time}', { time: hourToTime(a.meal.hour) })}
                sub={`${mealTitle(a.meal)} · ${fmtE(a.meal.totals.calories)} ${eu()}`}
                action={
                  <button
                    className="hit-44 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"
                    aria-label={t('Log {name} at {time}', { name: mealTitle(a.meal), time: hourToTime(a.meal.hour) })}
                    onClick={() => logUsualMeal(a.meal, today)}
                  >
                    <IconPlus width={18} height={18} />
                  </button>
                }
              />
            )
          return (
            <Row
              key="checkin"
              icon={a.daysLeft > 0 ? String(a.daysLeft) : <IconCalendar width={20} height={20} />}
              title={a.daysLeft > 0 ? tn(a.daysLeft, 'Check-in in {n} day', 'Check-in in {n} days') : t('Check-in is due')}
              sub={t('{n} of 7 days logged', { n: a.logged })}
              action={
                a.daysLeft === 0 ? (
                  <button className="btn btn-primary !rounded-full !px-4 !py-2.5 text-sm" onClick={() => openSheet('checkin')}>
                    {t('Check in')}
                  </button>
                ) : undefined
              }
            />
          )
        })}
      </section>
    </>
  )
}
