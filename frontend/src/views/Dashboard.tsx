import { useMemo, type ReactNode } from 'react'
import { DailyNutrition, EnergyBalance } from './DashboardPages'
import { BackupReminder } from '../components/BackupReminder'
import { NextActions, TodayCard } from '../components/TodayCard'
import { WeeklyReportCard } from '../components/WeeklyReport'
import { WeekList } from '../components/WeekList'
import { MiniBars, Sparkline } from '../components/charts'
import { IconChevron, IconSliders } from '../components/icons'
import { hasValidCalories } from '../lib/cleaning'
import { todayISO } from '../lib/dates'
import { sumNutrients } from '../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, formatDate, fmtW1, wu } from '../lib/format'
import { countThisWeek, energyBalance, goalProgress, habitDays } from '../lib/insights'
import { daysBetween } from '../lib/dates'
import { projectionText, useBasis, useDayLogs, useDayTargets, useGoalProjection, useNutrientContext, useSeries } from '../store/selectors'
import { nutrientByKey, nutrientTarget, sumNutrient } from '../lib/nutrients'
import { nutrientLabel } from '../i18n/nutrients'
import type { FoodLogEntry } from '../lib/types'
import { fmtAmount, GROUP_COLOR, TargetBar } from './Nutrients'
import { useStore } from '../store/useStore'
import { useUI, type Detail } from '../store/useUI'
import { t, tn } from '../i18n'

function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-baseline justify-between px-1">
      <h2 className="text-section font-semibold">{children}</h2>
      {right}
    </div>
  )
}

/**
 * A metric as a tile: label on top, the value, a short context line, and a small chart at the bottom edge. The
 * whole tile is a button. `wide` lays it out across the full width: value on the left, chart on the right.
 */
function MetricTile({
  title,
  subtitle,
  value,
  children,
  onClick,
  wide = false,
}: {
  title: string
  subtitle: string
  value: ReactNode
  children: ReactNode
  onClick?(): void
  wide?: boolean
}) {
  const text = (
    <div className="min-w-0">
      <div className="text-micro uppercase tracking-wider text-muted">{title}</div>
      <div className="mt-1 text-section font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted">{subtitle}</div>
    </div>
  )
  return (
    <button
      onClick={onClick}
      className={`pressable min-w-0 rounded-card bg-surface p-4 text-left ${wide ? 'grid grid-cols-[auto_1fr] items-center gap-4' : 'flex flex-col'}`}
    >
      {text}
      <div className={wide ? 'min-w-0' : 'mt-auto w-full pt-3'}>{children}</div>
    </button>
  )
}

/** Progress bar: track, fill in the data colour, optional target mark (2 px, text colour at 55 %). */
function Bar({ fraction, color, marker }: { fraction: number; color: string; marker?: number }) {
  return (
    <div className="relative h-2 rounded-full bg-track">
      <div className="absolute inset-0 overflow-hidden rounded-full">
        <div
          className="h-full w-full origin-left rounded-full transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)]"
          style={{ transform: `scaleX(${Math.min(1, Math.max(0, fraction))})`, background: color }}
        />
      </div>
      {marker != null && <span className="absolute top-0 h-full w-0.5 bg-text/55" style={{ left: `${Math.min(1, marker) * 100}%` }} />}
    </div>
  )
}

function HabitCard({ title, days, color, thisWeek, onClick }: { title: string; days: boolean[]; color: string; thisWeek: number; onClick(): void }) {
  return (
    <button onClick={onClick} className="pressable block w-full rounded-card bg-surface p-4 text-left">
      <div className="text-micro uppercase tracking-wider text-muted">{title}</div>
      <div className="mt-1 text-section font-semibold tabular-nums">
        {thisWeek}/7 <span className="text-label font-normal text-muted">{t('this week')}</span>
      </div>
      <div className="mt-0.5 text-xs text-muted">{t('Last 30 days')}</div>
      {/* One stroke per day: full height on days that count, a short stub on the others. */}
      <div className="mt-3 flex h-8 items-end gap-0.5" aria-hidden>
        {days.map((ok, i) => (
          <span key={i} className={`flex-1 rounded-full ${ok ? 'h-full' : 'h-2 bg-track'}`} style={ok ? { background: color } : undefined} />
        ))}
      </div>
    </button>
  )
}

function SeeAll({ onClick }: { onClick(): void }) {
  return (
    <button onClick={onClick} className="text-body font-medium underline underline-offset-4">
      {t('See all')}
    </button>
  )
}

/** Today's amount of one nutrient vs. its reference value (marker). */
function NutrientCard({ nutrientKey, logs, onClick }: { nutrientKey: string; logs: FoodLogEntry[]; onClick(): void }) {
  const { ctx } = useNutrientContext()
  const def = nutrientByKey(nutrientKey)!
  const total = sumNutrient(logs, def.key)
  return (
    <MetricTile title={nutrientLabel(def)} subtitle={t('Today')} value={total.coverage > 0 ? fmtAmount(total.amount, def.unit) : '–'} onClick={onClick}>
      <div className="flex h-11 items-center">
        <div className="w-full">
          <TargetBar amount={total.amount} target={nutrientTarget(def, ctx)} color={GROUP_COLOR[def.group]} />
        </div>
      </div>
    </MetricTile>
  )
}

export function Dashboard() {
  const s = useSeries()
  const targets = useDayTargets(todayISO())
  const goals = useStore((st) => st.goals)
  const daysMap = useStore((st) => st.days)
  const openDetail = (detail: Exclude<Detail, null>, key?: string) => useUI.getState().openDetail(detail, key)
  const today = todayISO()
  const logsToday = useDayLogs(today)
  const totals = sumNutrients(logsToday)
  const lastFat = Object.values(daysMap)
    .filter((d) => d.fatPercent != null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7)
    .map((d) => d.fatPercent!)

  const last7 = <T,>(a: T[]) => a.slice(-7)
  const balance = useMemo(() => energyBalance(s.grid, s.baseTdee, 7), [s])
  const logged = balance.filter((b) => b.balance != null)
  const avgBalance = logged.length ? logged.reduce((a, b) => a + b.balance!, 0) / logged.length : null
  const trendNow = useBasis()?.trendWeight
  const goal = goals.at(-1)
  const progress = goal && trendNow != null ? goalProgress(goal.startWeight, goal.goalWeight, trendNow) : null
  const needsGoalWeight = !goal || (goal.goalWeight == null && goal.rate !== 0)
  const projection = useGoalProjection()
  const goalEta = projection ? projectionText(projection.projection) : null
  const weighIns = habitDays(s.grid, (d) => d.scaleWeight != null)
  const loggedDays = habitDays(s.grid, hasValidCalories)
  const lastScale = s.grid
    .filter((d) => d.scaleWeight != null)
    .slice(-7)
    .map((d) => d.scaleWeight)
  const steps = last7(s.grid).map((d) => d.steps)
  const macros7 = last7(s.grid)

  return (
    <div className="min-h-dvh pb-dock-12">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-4 pb-2 pt-4">
          <div className="flex-1">
            <div className="text-micro uppercase tracking-wider text-muted">{formatDate(today, 'long')}</div>
            <h1 className="text-title font-[650] tracking-tight">{t('Overview')}</h1>
          </div>
          <button
            className="grid h-11 w-11 place-items-center rounded-full bg-surface-2"
            aria-label={t('Settings')}
            onClick={() => useUI.getState().setView('more')}
          >
            <IconSliders />
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4">
        <BackupReminder className="mt-2" />
        <TodayCard />
        <NextActions />
        <WeeklyReportCard className="mt-3" />

        <SectionTitle>{t('Week')}</SectionTitle>
        <WeekList />

        <SectionTitle>{t('Trends')}</SectionTitle>
        <div className="grid gap-3">
          <MetricTile
            wide
            title={t('Trend weight')}
            subtitle={t('Last 7 days')}
            value={trendNow != null ? `${fmtW1(trendNow)} ${wu()}` : '–'}
            onClick={() => openDetail('weight')}
          >
            <Sparkline values={last7(s.trendWeight)} color="var(--color-trend)" dots />
          </MetricTile>
          <MetricTile
            wide
            title={t('Expenditure')}
            subtitle={t('Last 7 days')}
            value={`${fmtE(s.baseTdee.at(-1))} ${eu()}`}
            onClick={() => openDetail('expenditure')}
          >
            <Sparkline values={last7(s.baseTdee)} color="var(--color-tdee)" dots />
          </MetricTile>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <MetricTile
            title={t('Energy balance')}
            subtitle={t('Last 7 days')}
            value={avgBalance == null ? '–' : t(avgBalance < 0 ? '{n} {unit}/day deficit' : '{n} {unit}/day surplus', { n: fmtE(Math.abs(avgBalance)) })}
          >
            <MiniBars values={balance.map((b) => b.balance)} color="var(--color-kcal)" zeroLine />
          </MetricTile>
          <MetricTile
            title={t('Goal Progress')}
            subtitle={
              !goal
                ? t('No goal')
                : daysBetween(goal.start, today) === 0
                  ? t('Started today')
                  : tn(daysBetween(goal.start, today), 'Since {n} day', 'Since {n} days')
            }
            value={progress != null ? `${Math.round(progress * 100)} %` : needsGoalWeight ? t('Set goal weight') : '–'}
            // Without a goal weight the card leads straight to setting one; otherwise to the progress page.
            onClick={() => (needsGoalWeight ? useUI.getState().openSheet('goal') : openDetail('goal'))}
          >
            <div className="flex h-11 flex-col justify-center gap-1.5">
              <Bar fraction={progress ?? 0} color="var(--color-carbs)" />
              {goal?.goalWeight != null && trendNow != null && (
                <span className="text-micro tabular-nums text-muted">
                  {/* Progress only counts towards the goal (a move the other way is 0, as in the bar). */}
                  {t('{done} / {total} {wu} → {goal} {wu}', {
                    done: fmtW1((progress ?? 0) * Math.abs(goal.startWeight - goal.goalWeight)),
                    total: fmtW1(Math.abs(goal.startWeight - goal.goalWeight)),
                    goal: fmtW1(goal.goalWeight),
                  })}
                  {goalEta && (
                    <>
                      <br />
                      {goalEta}
                    </>
                  )}
                </span>
              )}
            </div>
          </MetricTile>
        </div>

        <SectionTitle>{t('Day in detail')}</SectionTitle>
        <DailyNutrition />

        <SectionTitle>{t('Energy balance')}</SectionTitle>
        <EnergyBalance />

        <SectionTitle>{t('Consistency')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <HabitCard
            title={t('Weigh-ins')}
            days={weighIns}
            color="var(--color-carbs)"
            thisWeek={countThisWeek(daysMap, today, (d) => d.scaleWeight != null)}
            onClick={() => openDetail('weighins')}
          />
          <HabitCard
            title={t('Food Logging')}
            days={loggedDays}
            color="var(--color-kcal)"
            thisWeek={countThisWeek(daysMap, today, hasValidCalories)}
            onClick={() => openDetail('logging')}
          />
        </div>

        <SectionTitle right={<SeeAll onClick={() => openDetail('nutrients')} />}>{t('Nutrients')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <MetricTile title={t('Protein')} subtitle={t('Today')} value={`${fmt1(totals.protein)} g`} onClick={() => openDetail('nutrient', 'protein')}>
            <div className="flex h-11 items-center">
              <div className="w-full">
                <Bar fraction={targets ? totals.protein / targets.proteinG : 0} color="var(--color-protein)" />
              </div>
            </div>
          </MetricTile>
          <NutrientCard nutrientKey="fiber" logs={logsToday} onClick={() => openDetail('nutrient', 'fiber')} />
          <NutrientCard nutrientKey="Sugars (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Sugars (g)')} />
          <MetricTile title={t('Calories')} subtitle={t('Today')} value={`${fmtE(totals.calories)} ${eu()}`} onClick={() => openDetail('nutrient', 'calories')}>
            <div className="flex h-11 items-center">
              <div className="w-full">
                <Bar fraction={targets ? totals.calories / targets.kcal : 0} color="var(--color-kcal)" />
              </div>
            </div>
          </MetricTile>
          <MetricTile
            title={t('Macros')}
            subtitle={t('Last 7 days')}
            value={`${fmtE(macros7.at(-1)?.calories ?? 0)} ${eu()}`}
            onClick={() => openDetail('macros')}
          >
            <div className="flex h-11 items-end gap-1">
              {macros7.map((d) => {
                const p = 4 * (d.protein ?? 0),
                  f = 9 * (d.fat ?? 0),
                  c = 4 * (d.carbs ?? 0)
                const max = Math.max(1, ...macros7.map((x) => 4 * (x.protein ?? 0) + 9 * (x.fat ?? 0) + 4 * (x.carbs ?? 0)))
                return (
                  <div key={d.date} className="flex flex-1 flex-col-reverse overflow-hidden rounded-sm bg-surface-3" style={{ height: '100%' }}>
                    <span style={{ height: `${(p / max) * 100}%`, background: 'var(--color-protein)' }} />
                    <span style={{ height: `${(f / max) * 100}%`, background: 'var(--color-fat)' }} />
                    <span style={{ height: `${(c / max) * 100}%`, background: 'var(--color-carbs)' }} />
                  </div>
                )
              })}
            </div>
          </MetricTile>
          <NutrientCard nutrientKey="Sugars Added (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Sugars Added (g)')} />
          <NutrientCard nutrientKey="Saturated Fat (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Saturated Fat (g)')} />
          <NutrientCard nutrientKey="Leucine (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Leucine (g)')} />
        </div>

        <SectionTitle right={<SeeAll onClick={() => openDetail('body')} />}>{t('Body')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <MetricTile
            title={t('Scale Weight')}
            subtitle={t('Last 7 entries')}
            value={lastScale.length ? `${fmtW1(lastScale.at(-1))} ${wu()}` : '–'}
            onClick={() => openDetail('scale')}
          >
            <Sparkline values={lastScale} color="var(--color-carbs)" dots />
          </MetricTile>
          <MetricTile
            title={t('Body Fat')}
            subtitle={t('Last 7 entries')}
            value={lastFat.length ? `${fmt1(lastFat.at(-1))} %` : '–'}
            onClick={() => openDetail('body')}
          >
            {lastFat.length ? (
              <Sparkline values={lastFat} color="var(--color-fat)" dots />
            ) : (
              <div className="flex h-11 items-center text-xs text-muted">{t('Add it when you weigh in')}</div>
            )}
          </MetricTile>
        </div>

        <SectionTitle>{t('Activity')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <MetricTile title={t('Steps')} subtitle={t('Last 7 days')} value={`${fmt0(steps.at(-1) ?? 0)} ${t('steps')}`} onClick={() => openDetail('steps')}>
            <MiniBars values={steps} color="var(--color-tdee)" />
          </MetricTile>
        </div>

        <SectionTitle>{t('More')}</SectionTitle>
        <section className="divide-y divide-line rounded-card bg-surface">
          {(
            [
              ['nutrition', t('Nutrition Data')],
              ['weights', t('Scale Weight')],
            ] as const
          ).map(([d, label]) => (
            <button
              key={d}
              onClick={() => openDetail(d)}
              className="flex w-full items-center justify-between px-4 py-4 text-left text-body active:bg-surface-2"
            >
              {label}
              <IconChevron width={16} height={16} className="text-muted" />
            </button>
          ))}
        </section>
      </main>
    </div>
  )
}
