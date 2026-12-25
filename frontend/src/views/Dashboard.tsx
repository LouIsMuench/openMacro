import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { IconChevron } from '../components/icons'
import { DailyNutrition, EnergyBalance } from './DashboardPages'
import { NextActions } from '../components/TodayCard'
import { MonthReportCard, WeeklyReportCard } from '../components/WeeklyReport'
import { WeekList } from '../components/WeekList'
import { MiniBars, Sparkline } from '../components/charts'
import { hasValidCalories } from '../lib/cleaning'
import { addDays, todayISO } from '../lib/dates'
import { sumNutrients } from '../lib/foodLog'
import { eu, fmt0, fmt1, fmtAmount, fmtE, formatDate, fmtW1, wu } from '../lib/format'
import { avgOf, bodyComposition, countThisWeek, energyBalance, goalProgress, habitDays } from '../lib/insights'
import { macroKcal } from '../lib/metrics'
import { ProgressBar } from '../components/ui/ProgressBar'
import { daysBetween } from '../lib/dates'
import { projectionText, useBasis, useDayLogs, useDayTargets, useGoalProjection, useNutrientContext, useSeries } from '../store/selectors'
import { hasKnownMinimum, nutrientByKey, nutrientGaps, nutrientTarget, sumNutrient } from '../lib/nutrients'
import { nutrientLabel } from '../i18n/nutrients'
import type { FoodLogEntry, ISODate } from '../lib/types'
import { GROUP_COLOR } from '../components/nutrientColors'
import { TargetBar } from './Nutrients'
import { useStore } from '../store/useStore'
import { useUI, type Detail } from '../store/useUI'
import { t, tn, type TKey } from '../i18n'
import { visibleOverview, WIDE_CARDS, type OverviewCardId, type OverviewSectionId } from '../lib/overviewLayout'

export const SECTION_TITLE: Record<OverviewSectionId, TKey> = {
  week: 'Week',
  trends: 'Trends',
  consistency: 'Consistency',
  nutrients: 'Nutrients',
  body: 'Body',
}

/** Sections whose heading links to a detail page ("See all"). */
const SEE_ALL: Partial<Record<OverviewSectionId, Exclude<Detail, null>>> = { nutrients: 'nutrients', body: 'body' }

/** What an empty tile shows instead of "–" or "0": the next step, in muted text ([O-03]). */
function Hint({ children }: { children: ReactNode }) {
  return <span className="text-body font-normal text-muted">{children}</span>
}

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
      <div className="mt-0.5 text-label text-muted">{subtitle}</div>
    </div>
  )
  return (
    <button
      onClick={onClick}
      className={`pressable min-w-0 rounded-card bg-surface p-4 text-left ${wide ? 'grid grid-cols-[auto_1fr] items-center gap-4' : 'flex flex-col'}`}
    >
      {text}
      <div className={wide ? 'min-w-0' : 'mt-auto w-full pt-2'}>{children}</div>
    </button>
  )
}

function HabitCard({ title, days, color, thisWeek, onClick }: { title: string; days: boolean[]; color: string; thisWeek: number; onClick(): void }) {
  return (
    <button onClick={onClick} className="pressable block w-full rounded-card bg-surface p-4 text-left">
      <div className="text-micro uppercase tracking-wider text-muted">{title}</div>
      <div className="mt-1 text-section font-semibold tabular-nums">
        {thisWeek}/7 <span className="text-label font-normal text-muted">{t('this week')}</span>
      </div>
      <div className="mt-0.5 text-label text-muted">{t('Last 30 days')}</div>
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
    <button onClick={onClick} className="btn-text -mr-3">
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
    <MetricTile
      title={nutrientLabel(def)}
      subtitle={t('Today')}
      value={total.coverage > 0 ? fmtAmount(total.amount, def.unit) : <Hint>{logs.length ? t('no data') : t('Log food to see this')}</Hint>}
      onClick={onClick}
    >
      <div className="flex h-11 items-center">
        <div className="w-full">
          <TargetBar amount={total.amount} target={nutrientTarget(def, ctx)} color={GROUP_COLOR[def.group]} />
        </div>
      </div>
    </MetricTile>
  )
}

/**
 * The micronutrient the window stayed furthest below its reference value. Nutrients the logged foods barely
 * report are left out (see nutrientGaps), so the card never calls a missing value a shortfall.
 */
function MicroGapCard({ dates, onClick }: { dates: ISODate[]; onClick(): void }) {
  const { ctx } = useNutrientContext()
  const foodLogs = useStore((st) => st.foodLogs)
  const logs = useMemo(() => {
    const window = new Set(dates)
    return foodLogs.filter((l) => window.has(l.date))
  }, [foodLogs, dates])
  // Only days with entries are measured: an unlogged day would make every nutrient look short.
  const loggedDays = new Set(logs.map((l) => l.date)).size
  const gap = loggedDays ? nutrientGaps(logs, ctx, { days: loggedDays, limit: 1 })[0] : undefined
  return (
    <MetricTile
      title={t('Micronutrients')}
      subtitle={t('7 days before today')}
      value={
        gap ? (
          `${nutrientLabel(gap.def)} ${Math.round(gap.share * 100)} %`
        ) : (
          <Hint>{!logs.length ? t('Log food to see this') : hasKnownMinimum(logs, ctx) ? t('All known values reached') : t('no data')}</Hint>
        )
      }
      onClick={onClick}
    >
      <div className="flex h-11 items-center">
        <div className="w-full">{gap && <TargetBar amount={gap.amount} target={{ kind: 'min', value: gap.target }} color={GROUP_COLOR[gap.def.group]} />}</div>
      </div>
    </MetricTile>
  )
}

export function Dashboard() {
  const s = useSeries()
  const [balanceOpen, setBalanceOpen] = useState(false)
  const targets = useDayTargets(todayISO())
  const goals = useStore((st) => st.goals)
  const daysMap = useStore((st) => st.days)
  const openDetail = (detail: Exclude<Detail, null>, key?: string) => useUI.getState().openDetail(detail, key)
  const today = todayISO()
  const logsToday = useDayLogs(today)
  const totals = sumNutrients(logsToday)
  const lastFat = bodyComposition(daysMap)
    .slice(-7)
    .map((r) => r.pct)

  const last7 = <T,>(a: T[]) => a.slice(-7)
  const balance = useMemo(() => energyBalance(s.grid, s.baseTdee, 7), [s])
  const avgBalance = avgOf(balance.map((b) => b.balance))
  const trendNow = useBasis()?.trendWeight
  const goal = goals.at(-1)
  const progress = goal && trendNow != null ? goalProgress(goal.startWeight, goal.goalWeight, trendNow) : null
  // A gain/loss goal without a goal weight (or one equal to the start weight) has no progress to show: set one first.
  const needsGoalWeight = !goal || (goal.rate !== 0 && (goal.goalWeight == null || goal.goalWeight === goal.startWeight))
  const projection = useGoalProjection()
  const goalEta = projection ? projectionText(projection.projection) : null
  const loggedRecent = s.grid.slice(-14).filter(hasValidCalories).length
  const weighIns = habitDays(s.grid, (d) => d.scaleWeight != null)
  const loggedDays = habitDays(s.grid, hasValidCalories)
  const lastScale = s.grid
    .filter((d) => d.scaleWeight != null)
    .slice(-7)
    .map((d) => d.scaleWeight)
  const steps = last7(s.grid).map((d) => d.steps)
  // Without today: a day that has only had breakfast would count as a full one.
  const daysBefore = useMemo(() => s.grid.filter((d) => d.date < today && d.date >= addDays(today, -7)).map((d) => d.date), [s, today])
  const macros7 = last7(s.grid).map((d) => ({ date: d.date, calories: d.calories, ...macroKcal(d) }))
  const macroMax = Math.max(1, ...macros7.map((d) => d.protein + d.fat + d.carbs))
  const layout = useStore((st) => st.settings.overviewLayout)
  const sections = useMemo(() => visibleOverview(layout), [layout])
  const customize = () => {
    const ui = useUI.getState()
    ui.setView('more')
    ui.set({ morePage: 'overview' })
  }

  // Every card of the Overview, by id; the layout (settings.overviewLayout) decides order and visibility.
  const cards: Record<OverviewCardId, ReactNode> = {
    weekList: <WeekList />,
    monthReview: <MonthReportCard />,
    trendWeight: (
      <MetricTile
        title={t('Trend weight')}
        subtitle={t('Last 7 days')}
        value={trendNow != null ? `${fmtW1(trendNow)} ${wu()}` : <Hint>{t('Weigh in to start your trend')}</Hint>}
        onClick={() => openDetail('weight')}
      >
        <Sparkline values={last7(s.trendWeight)} color="var(--color-trend)" />
      </MetricTile>
    ),
    expenditure: (
      <MetricTile title={t('Expenditure')} subtitle={t('Last 7 days')} value={`${fmtE(s.baseTdee.at(-1))} ${eu()}`} onClick={() => openDetail('expenditure')}>
        <Sparkline values={last7(s.baseTdee)} color="var(--color-tdee)" />
      </MetricTile>
    ),
    energyBalance: (
      <MetricTile
        title={t('Energy balance')}
        subtitle={t('Last 7 days')}
        value={
          avgBalance == null ? (
            // An empty tile says what is missing ([O-03]): days with food logged in the last 14.
            <Hint>{t('Log {n} more days to see this', { n: Math.max(1, 5 - loggedRecent) })}</Hint>
          ) : (
            t(avgBalance < 0 ? '{n} {unit}/day deficit' : '{n} {unit}/day surplus', { n: fmtE(Math.abs(avgBalance)) })
          )
        }
        onClick={() => openDetail('expenditure')}
      >
        <MiniBars values={balance.map((b) => b.balance)} color="var(--color-kcal)" zeroLine />
      </MetricTile>
    ),
    goalProgress: (
      <MetricTile
        title={t('Goal Progress')}
        subtitle={
          !goal
            ? t('No goal')
            : daysBetween(goal.start, today) === 0
              ? t('Started today')
              : tn(daysBetween(goal.start, today), 'Since {n} day', 'Since {n} days')
        }
        value={
          progress != null ? (
            `${Math.round(progress * 100)} %`
          ) : needsGoalWeight ? (
            t('Set goal weight')
          ) : trendNow == null ? (
            <Hint>{t('Weigh in to start your trend')}</Hint>
          ) : (
            // Only a maintenance goal is left here (a gain/loss goal without a usable goal weight is caught above).
            t('Maintain')
          )
        }
        // Without a goal weight the card leads straight to setting one; otherwise to the progress page.
        onClick={() => (needsGoalWeight ? useUI.getState().openSheet('goal') : openDetail('goal'))}
      >
        <div className="flex h-11 flex-col justify-center gap-1.5">
          <ProgressBar fraction={progress ?? 0} color="var(--color-muted)" />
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
    ),
    // The 30-day view of the energy balance, folded: the tile above already shows the number ([O-06], one number once).
    balance30: (
      <section className="rounded-card bg-surface">
        <button
          type="button"
          className="flex min-h-14 w-full items-center justify-between px-4 text-left text-body"
          aria-expanded={balanceOpen}
          onClick={() => setBalanceOpen((o) => !o)}
        >
          {t('Energy balance – last 30 days')}
          <IconChevron width={20} height={20} className={`text-muted ${balanceOpen ? '-rotate-90' : 'rotate-90'}`} aria-hidden />
        </button>
        {balanceOpen && (
          <div className="px-4 pb-4">
            <EnergyBalance />
          </div>
        )}
      </section>
    ),
    weighIns: (
      <HabitCard
        title={t('Weigh-ins')}
        days={weighIns}
        color="var(--color-muted)"
        thisWeek={countThisWeek(daysMap, today, (d) => d.scaleWeight != null)}
        onClick={() => openDetail('weighins')}
      />
    ),
    foodLogging: (
      <HabitCard
        title={t('Food Logging')}
        days={loggedDays}
        color="var(--color-kcal)"
        thisWeek={countThisWeek(daysMap, today, hasValidCalories)}
        onClick={() => openDetail('logging')}
      />
    ),
    protein: (
      <MetricTile
        title={t('Protein')}
        subtitle={t('Today')}
        value={logsToday.length ? `${fmt1(totals.protein)} g` : <Hint>{t('Log food to see this')}</Hint>}
        onClick={() => openDetail('nutrient', 'protein')}
      >
        <div className="flex h-11 items-center">
          <div className="w-full">
            <ProgressBar fraction={targets ? totals.protein / targets.proteinG : 0} color="var(--color-protein)" />
          </div>
        </div>
      </MetricTile>
    ),
    fiber: <NutrientCard nutrientKey="fiber" logs={logsToday} onClick={() => openDetail('nutrient', 'fiber')} />,
    sugars: <NutrientCard nutrientKey="Sugars (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Sugars (g)')} />,
    micros: <MicroGapCard dates={daysBefore} onClick={() => openDetail('nutrients')} />,
    macros: (
      <MetricTile
        title={t('Macros')}
        subtitle={t('Last 7 days')}
        value={macros7.at(-1)?.calories != null ? `${fmtE(macros7.at(-1)?.calories)} ${eu()}` : <Hint>{t('Log food to see this')}</Hint>}
        onClick={() => openDetail('macros')}
      >
        <div className="flex h-11 items-end gap-1">
          {macros7.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col-reverse overflow-hidden rounded-full bg-track" style={{ height: '100%' }}>
              <span style={{ height: `${(d.protein / macroMax) * 100}%`, background: 'var(--color-protein)' }} />
              <span style={{ height: `${(d.fat / macroMax) * 100}%`, background: 'var(--color-fat)' }} />
              <span style={{ height: `${(d.carbs / macroMax) * 100}%`, background: 'var(--color-carbs)' }} />
            </div>
          ))}
        </div>
      </MetricTile>
    ),
    scaleWeight: (
      <MetricTile
        title={t('Scale Weight')}
        subtitle={t('Last 7 entries')}
        value={lastScale.length ? `${fmtW1(lastScale.at(-1))} ${wu()}` : <Hint>{t('Weigh in to see this')}</Hint>}
        onClick={() => openDetail('scale')}
      >
        <Sparkline values={lastScale} color="var(--color-muted)" />
      </MetricTile>
    ),
    bodyFat: (
      <MetricTile
        title={t('Body Fat')}
        subtitle={t('Last 7 entries')}
        value={lastFat.length ? `${fmt1(lastFat.at(-1))} %` : <Hint>{t('Add it when you weigh in')}</Hint>}
        onClick={() => openDetail('body')}
      >
        {lastFat.length > 0 && <Sparkline values={lastFat} color="var(--color-muted)" />}
      </MetricTile>
    ),
    steps: (
      <MetricTile
        title={t('Steps')}
        subtitle={t('Last 7 days')}
        value={steps.at(-1) != null ? `${fmt0(steps.at(-1))} ${t('steps')}` : <Hint>{t('Log steps to see this')}</Hint>}
        onClick={() => openDetail('steps')}
      >
        <MiniBars values={steps} color="var(--color-muted)" />
      </MetricTile>
    ),
  }

  return (
    <div className="min-h-dvh pb-dock-12">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-4 pb-2 pt-4">
          <div className="flex-1">
            <div className="text-micro uppercase tracking-wider text-muted">{formatDate(today, 'long')}</div>
            <h1 className="text-title font-[650] tracking-tight">{t('Overview')}</h1>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4">
        <div className="mt-3">
          <DailyNutrition date={today} />
        </div>
        <NextActions />
        <WeeklyReportCard className="mt-3" />

        {sections.map((section) => (
          <section key={section.id} aria-label={t(SECTION_TITLE[section.id])} data-overview-section={section.id}>
            <SectionTitle right={SEE_ALL[section.id] && <SeeAll onClick={() => openDetail(SEE_ALL[section.id]!)} />}>
              {t(SECTION_TITLE[section.id])}
            </SectionTitle>
            <div className="grid grid-cols-2 gap-3">
              {section.cards.map((id) =>
                WIDE_CARDS.has(id) ? (
                  <div key={id} className="col-span-2 min-w-0">
                    {cards[id]}
                  </div>
                ) : (
                  <Fragment key={id}>{cards[id]}</Fragment>
                ),
              )}
            </div>
          </section>
        ))}

        <div className="mt-8 flex justify-center">
          <button type="button" className="btn-text" onClick={customize}>
            {t('Customize overview')}
          </button>
        </div>
      </main>
    </div>
  )
}
