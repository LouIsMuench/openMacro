import { locale, t, tn, type TKey } from '../i18n'
import { useState, type ReactNode } from 'react'
import { IconCalendar, IconCheck, IconPencil, IconPlus, IconTarget } from '../components/icons'
import { goalTypeOf, type GoalType } from '../lib/checkIn'
import { describeCheckIn, explainCheckIn } from '../lib/coaching'
import { todayISO } from '../lib/dates'
import { eu, fmtE, formatDate, fmtW1, toW, wu } from '../lib/format'
import { daysUntilCheckIn } from '../lib/insights'
import { projectionText, useBasis, useGoalProjection, useTargets } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { distributeWeekly, highDayOffsets, UNIFORM } from '../lib/program'
import { pct, ProgramBars, TYPE_LABEL } from './strategy/shared'

const GOAL_LABEL: Record<GoalType, TKey> = { cut: 'Weight Loss Goal', maintain: 'Maintenance Goal', bulk: 'Weight Gain Goal' }
/**
 * Countdown to the next check-in as a strip of seven segments: the days since the last check-in are filled, the rest
 * are empty. When it is due, a button starts the check-in.
 */
function CheckInStrip({ daysLeft, onCheckIn }: { daysLeft: number; onCheckIn(): void }) {
  const passed = Math.min(7, Math.max(0, 7 - daysLeft))
  return (
    <section className="rounded-card bg-surface p-4">
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < passed ? 'bg-text' : 'bg-track'}`} />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-body font-semibold">{daysLeft > 0 ? tn(daysLeft, 'Check-in in {n} day', 'Check-in in {n} days') : t('Check-in is due')}</p>
        {daysLeft <= 0 && (
          <button className="btn btn-primary text-body" onClick={onCheckIn}>
            {t('Check in')}
          </button>
        )}
      </div>
    </section>
  )
}

function PillButton({ children, onClick }: { children: ReactNode; onClick(): void }) {
  return (
    <button onClick={onClick} className="btn whitespace-nowrap text-body">
      {children}
    </button>
  )
}

export function Strategy() {
  const settings = useStore((s) => s.settings)
  const stored = useStore((s) => s.targets)
  const goals = useStore((s) => s.goals)
  const checkIns = useStore((s) => s.checkIns)
  const projection = useGoalProjection()
  const goalDate = projection ? projectionText(projection.projection) : null
  const targets = useTargets()
  const basis = useBasis()
  const { openSheet } = useUI.getState()
  const today = todayISO()
  const daysLeft = daysUntilCheckIn(stored?.setOn, today)
  const current = goals.at(-1)
  const type = goalTypeOf(current?.rate ?? 0)
  const kgWeek = current && basis ? (current.rate / 100) * basis.trendWeight : null

  return (
    <div className="min-h-dvh pb-dock-12">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-4 pb-2 pt-4">
          <div className="flex-1">
            <div className="text-micro uppercase tracking-wider text-muted">{formatDate(today, 'long')}</div>
            <h1 className="text-title font-[650] tracking-tight">{t('Plan')}</h1>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4">
        <div className="mt-2">
          <CheckInStrip daysLeft={daysLeft} onCheckIn={() => openSheet('checkin')} />
        </div>
        <div className="mt-2 flex justify-center gap-6">
          <button className="flex items-center gap-1.5 text-body" onClick={() => openSheet('goal')}>
            <IconTarget width={20} height={20} className="text-accent" />
            {t('Goal')}
          </button>
          <button className="flex items-center gap-1.5 text-body" onClick={() => openSheet('checkin')}>
            <IconCalendar width={20} height={20} />
            {t('Check-In')}
          </button>
        </div>

        <h2 className="mb-3 mt-8 text-section font-semibold">{t('Active')}</h2>
        <section className="rounded-card bg-surface p-4">
          <div className="text-section font-semibold">{t('Adaptive plan')}</div>
          <div className="mb-3 text-label text-muted">
            {stored ? `${formatDate(stored.setOn, 'short')} – ${t('Now')}` : t('No check-in yet – provisional targets')}
          </div>
          {targets ? (
            <ProgramBars days={distributeWeekly(targets, settings.program ? highDayOffsets(settings.program.highDays, settings.program.extraKcal) : UNIFORM)} />
          ) : (
            <p className="text-label text-muted">{t('No data yet.')}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <PillButton onClick={() => openSheet('checkin')}>
              <IconPlus width={16} height={16} />
              {t('Update targets')}
            </PillButton>
            <PillButton onClick={() => openSheet('program')}>
              <IconPencil width={16} height={16} />
              {t('Customize plan')}
            </PillButton>
          </div>
        </section>

        {current && (
          <section className="mt-3 rounded-card bg-surface p-4">
            <div className="text-section font-semibold">{t(GOAL_LABEL[type])}</div>
            <div className="mb-3 text-label text-muted">
              {formatDate(current.start, 'short')} – {t('Now')}
            </div>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <div>
                <div className="text-value font-semibold">
                  {current.goalWeight != null ? fmtW1(current.goalWeight) : '–'}
                  <span className="text-body font-normal"> {wu()}</span>
                </div>
                <div className="text-label text-muted">{t('Goal weight')}</div>
              </div>
              <div>
                <div className="text-value font-semibold">
                  {kgWeek != null ? `${kgWeek > 0 ? '+' : ''}${toW(kgWeek)!.toLocaleString(locale(), { maximumFractionDigits: 2 })}` : '–'}
                  <span className="text-body font-normal"> {wu()}</span>
                </div>
                <div className="text-label text-muted">{t('Rate / week')}</div>
              </div>
              <div>
                <div className="text-value font-semibold">{pct(current.rate)}</div>
                <div className="text-label text-muted">{t('Rate / week')}</div>
              </div>
            </div>
            {goalDate && (
              <p className="mt-3 text-body" data-testid="goal-date">
                {goalDate}
                {projection?.projection.status === 'on-track'
                  ? ` · ${tn(Math.ceil(projection.projection.weeks), '{n} week at this rate', '{n} weeks at this rate')}`
                  : ''}
              </p>
            )}
            <DietBreakRow />
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <PillButton onClick={() => openSheet('goal')}>
                <IconPlus width={16} height={16} />
                {t('New Goal')}
              </PillButton>
              <PillButton onClick={() => openSheet('goal')}>
                <IconPencil width={16} height={16} />
                {t('Edit Goal')}
              </PillButton>
            </div>
          </section>
        )}

        {!current && (
          <section className="mt-3 rounded-card bg-surface p-4">
            <div className="text-section font-semibold">{t('No active goal')}</div>
            <p className="mb-3 text-label text-muted">{t('Choose whether you want to lose, maintain or gain – this drives your daily targets.')}</p>
            <PillButton onClick={() => openSheet('goal')}>
              <IconPlus width={16} height={16} />
              {t('Set Goal')}
            </PillButton>
          </section>
        )}

        {checkIns.length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-section font-semibold">{t('Check-In History')}</h2>
            <section className="divide-y divide-line rounded-card bg-surface">
              {[...checkIns]
                .reverse()
                .slice(0, 12)
                .map((c) => {
                  const e = explainCheckIn(c.before && c.prevBasis ? { kcal: c.before.kcal, ...c.prevBasis } : c.before, { kcal: c.after.kcal, ...c.basis })
                  return (
                    <div key={c.date} className="px-4 py-3.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-label text-muted">{formatDate(c.date, 'medium')}</span>
                        <span className="text-body font-semibold tabular-nums">
                          {c.before ? `${fmtE(c.before.kcal)} → ` : ''}
                          {fmtE(c.after.kcal)} {eu()}
                        </span>
                      </div>
                      <div className="text-label text-muted">
                        {describeCheckIn(e)} · {t('{n} {unit} expenditure', { n: fmtE(c.basis.tdee) })} · {fmtW1(c.basis.trendWeight)} {wu()}
                      </div>
                    </div>
                  )
                })}
            </section>
          </>
        )}

        {goals.length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-section font-semibold">{t('Goal History')}</h2>
            <section className="divide-y divide-line rounded-card bg-surface">
              {[...goals].reverse().map((g, i) => (
                <div key={`${g.start}-${i}`} className="flex items-center justify-between px-4 py-3.5">
                  <div>
                    <div className="text-label text-muted">
                      {formatDate(g.start, 'medium')} – {g.end ? formatDate(g.end, 'medium') : t('Now')}
                    </div>
                    <div className="text-body font-semibold tabular-nums">
                      {fmtW1(g.startWeight)} {wu()}
                      {g.endWeight != null ? ` → ${fmtW1(g.endWeight)} ${wu()}` : ''}
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-body">
                    {t(TYPE_LABEL[goalTypeOf(g.rate)])}
                    {g.end ? <IconCheck width={16} height={16} /> : <span className="text-muted">{t('active')}</span>}
                  </span>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

/** Diet break: a few weeks at maintenance, then the previous rate again (applied at the check-ins). */
function DietBreakRow() {
  const dietBreak = useStore((s) => s.settings.dietBreak)
  const rate = useStore((s) => s.settings.goalRatePctPerWeek)
  const [weeks, setWeeks] = useState(2)
  const { startDietBreak, endDietBreak } = useStore.getState()
  const { showToast } = useUI.getState()
  if (dietBreak) {
    return (
      <div className="mt-3 flex items-center justify-between gap-3 rounded-control bg-surface-2 px-3 py-2.5 text-body" data-testid="diet-break">
        <span>
          {t('Diet break until {date} – maintenance calories, then back to {rate}/week.', {
            date: formatDate(dietBreak.until, 'medium'),
            rate: pct(dietBreak.resumeRate),
          })}
        </span>
        <button
          className="shrink-0 underline underline-offset-4"
          onClick={() => {
            endDietBreak()
            showToast(t('Diet break ended – applies at the next check-in'))
          }}
        >
          {t('End')}
        </button>
      </div>
    )
  }
  if (rate === 0) return null
  return (
    <div className="mt-3 flex items-center gap-2 text-body">
      <span className="flex-1 text-muted">{t('Diet break')}</span>
      <select className="field !w-auto !py-1" aria-label={t('Diet break length')} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
        {[1, 2, 3, 4].map((w) => (
          <option key={w} value={w}>
            {tn(w, '{n} week', '{n} weeks')}
          </option>
        ))}
      </select>
      <button
        className="btn !px-3 !py-1.5 text-body"
        onClick={() => {
          startDietBreak(weeks, todayISO())
          showToast(t('Diet break planned – run the check-in to switch to maintenance'))
        }}
      >
        {t('Start')}
      </button>
    </div>
  )
}
