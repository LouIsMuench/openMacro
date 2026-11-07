import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { DailyNutrition, EnergyBalance } from './DashboardPages'
import { BackupReminder } from '../components/BackupReminder'
import { NextActions, TodayCard } from '../components/TodayCard'
import { WeeklyReportCard } from '../components/WeeklyReport'
import { MiniBars, Sparkline } from '../components/charts'
import { IconChevron, IconChevronLeft, IconChevronRight, IconSliders } from '../components/icons'
import { hasValidCalories } from '../lib/cleaning'
import { addDays, todayISO } from '../lib/dates'
import { sumNutrients } from '../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, formatDate, fmtW1, wu } from '../lib/format'
import { countThisWeek, energyBalance, goalProgress, habitDays, weekOf } from '../lib/insights'
import { macroProgress } from '../lib/progress'
import { daysBetween } from '../lib/dates'
import { projectionText, useBasis, useDayLogs, useDayTargets, useGoalProjection, useNutrientContext, useSeries, useTargetsFor } from '../store/selectors'
import { nutrientByKey, nutrientTarget, sumNutrient } from '../lib/nutrients'
import { nutrientLabel } from '../i18n/nutrients'
import type { FoodLogEntry } from '../lib/types'
import { fmtAmount, GROUP_COLOR, TargetBar } from './Nutrients'
import { useStore } from '../store/useStore'
import { useUI, type Detail } from '../store/useUI'
import { Segmented } from '../components/Segmented'
import { t, tn } from '../i18n'

function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-7 flex items-baseline justify-between px-1">
      <h2 className="text-[22px] font-semibold">{children}</h2>
      {right}
    </div>
  )
}

function InsightCard({
  title,
  subtitle,
  value,
  children,
  onClick,
}: {
  title: string
  subtitle: string
  value: ReactNode
  children: ReactNode
  onClick?(): void
}) {
  return (
    <button onClick={onClick} className="flex min-w-0 flex-col rounded-2xl bg-surface p-3.5 text-left active:bg-surface-2">
      <div className="text-[15px] font-semibold">{title}</div>
      <div className="text-xs text-muted">{subtitle}</div>
      <div className="my-2 w-full">{children}</div>
      <div className="mt-auto flex w-full items-center justify-between text-[15px] font-semibold tabular-nums">
        <span className="truncate">{value}</span>
        {onClick && <IconChevron width={16} height={16} className="shrink-0 text-muted" />}
      </div>
    </button>
  )
}

function Bar({ fraction, color, marker }: { fraction: number; color: string; marker?: number }) {
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-surface-3">
      <div className="h-full rounded-full" style={{ width: `${Math.min(1, Math.max(0, fraction)) * 100}%`, background: color }} />
      {marker != null && <span className="absolute top-0 h-full w-0.5 bg-text" style={{ left: `${Math.min(1, marker) * 100}%` }} />}
    </div>
  )
}

function WeeklyNutrition() {
  const today = todayISO()
  const selected = useUI((s) => s.selectedDate)
  const selectDate = useUI((s) => s.selectDate)
  const days = useStore((s) => s.days)
  const targetsFor = useTargetsFor()
  const [mode, setMode] = useState<'eaten' | 'remaining'>('remaining')
  const week = weekOf(selected)
  const rows = [
    { key: 'calories', tk: 'kcal', color: 'var(--color-kcal)', unit: '' },
    { key: 'protein', tk: 'proteinG', color: 'var(--color-protein)', unit: t('P') },
    { key: 'fat', tk: 'fatG', color: 'var(--color-fat)', unit: t('F') },
    { key: 'carbs', tk: 'carbsG', color: 'var(--color-carbs)', unit: t('C') },
  ] as const

  // Horizontal swipes page the dashboard carousel; the week changes with the arrows.
  const shiftWeek = (dir: 1 | -1) => selectDate(addDays(selected, 7 * dir))
  const range = `${formatDate(week[0], 'short')} – ${formatDate(week[6], 'short')}`

  return (
    <section className="rounded-2xl bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <button className="rounded-full p-1.5 active:bg-surface-2" onClick={() => shiftWeek(-1)} aria-label={t('Previous week')}>
          <IconChevronLeft width={18} height={18} />
        </button>
        <span className="text-sm text-muted">{weekOf(today)[0] === week[0] ? t('This week') : range}</span>
        <button
          className="rounded-full p-1.5 active:bg-surface-2 disabled:opacity-30"
          onClick={() => shiftWeek(1)}
          aria-label={t('Next week')}
          disabled={week[0] >= weekOf(today)[0]}
        >
          <IconChevronRight width={18} height={18} />
        </button>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-4">
        <div className="grid grid-cols-7 gap-1.5">
          {rows.map((r) =>
            week.map((d) => {
              const v = days[d]?.[r.key] ?? 0
              const p = macroProgress(v, targetsFor(d)?.[r.tk] ?? 0)
              const fill = mode === 'eaten' ? p.fraction : d > today ? 1 : 1 - p.fraction
              return (
                <button
                  key={`${r.key}-${d}`}
                  onClick={() => selectDate(d)}
                  aria-label={d}
                  className={`relative h-9 overflow-hidden rounded-md bg-surface-3 ${d === selected ? 'ring-2 ring-text' : ''}`}
                >
                  <span className="absolute inset-x-0 bottom-0" style={{ height: `${fill * 100}%`, background: r.color, opacity: d > today ? 0.35 : 0.9 }} />
                </button>
              )
            }),
          )}
          {week.map((d) => (
            <span key={d} className={`text-center text-xs ${d === selected ? 'font-bold text-text' : 'text-muted'}`}>
              {formatDate(d, 'dayLetter')}
            </span>
          ))}
        </div>
        <div className="flex flex-col justify-between pb-5">
          {rows.map((r) => {
            const v = days[selected]?.[r.key] ?? 0
            const target = targetsFor(selected)?.[r.tk]
            const p = macroProgress(v, target ?? 0)
            return (
              <div key={r.key} className="h-9 text-right leading-tight tabular-nums">
                <div className="text-[15px] font-semibold">
                  {r.key === 'calories' ? fmtE(mode === 'eaten' ? v : p.remaining) : fmt0(mode === 'eaten' ? v : p.remaining)}
                  {r.unit && <span className="ml-0.5 text-xs">{r.unit}</span>}
                </div>
                <div className="text-[11px] text-muted">{t('of {n}', { n: r.key === 'calories' ? fmtE(target) : fmt0(target) })}</div>
              </div>
            )
          })}
        </div>
      </div>
      <Segmented
        label={t('Show')}
        value={mode}
        onChange={setMode}
        className="mx-auto mt-3"
        options={[
          ['eaten', t('Eaten')],
          ['remaining', t('Remaining')],
        ]}
      />
    </section>
  )
}

function HabitCard({ title, days, color, thisWeek, onClick }: { title: string; days: boolean[]; color: string; thisWeek: number; onClick(): void }) {
  return (
    <button onClick={onClick} className="block w-full rounded-2xl bg-surface p-3.5 text-left active:bg-surface-2">
      <div className="text-[15px] font-semibold">{title}</div>
      <div className="text-xs text-muted">{t('Last 30 days')}</div>
      <div className="my-3 grid grid-cols-10 gap-1">
        {days.map((ok, i) => (
          <span key={i} className="aspect-square rounded-[3px]" style={{ background: ok ? color : 'var(--color-surface-3)' }} />
        ))}
      </div>
      <div className="text-[15px] font-semibold">
        {thisWeek}/7 <span className="font-normal text-muted">{t('this week')}</span>
      </div>
    </button>
  )
}

function SeeAll({ onClick }: { onClick(): void }) {
  return (
    <button onClick={onClick} className="text-[15px] font-medium underline underline-offset-4">
      {t('See all')}
    </button>
  )
}

/** Today's amount of one nutrient vs. its reference value (marker), like the reference dashboard cards. */
function NutrientCard({ nutrientKey, logs, onClick }: { nutrientKey: string; logs: FoodLogEntry[]; onClick(): void }) {
  const { ctx } = useNutrientContext()
  const def = nutrientByKey(nutrientKey)!
  const total = sumNutrient(logs, def.key)
  return (
    <InsightCard title={nutrientLabel(def)} subtitle={t('Today')} value={total.coverage > 0 ? fmtAmount(total.amount, def.unit) : '–'} onClick={onClick}>
      <div className="flex h-11 items-center">
        <div className="w-full">
          <TargetBar amount={total.amount} target={nutrientTarget(def, ctx)} color={GROUP_COLOR[def.group]} />
        </div>
      </div>
    </InsightCard>
  )
}

/** Swipeable top section: weekly nutrition, energy balance, daily nutrition (scroll-snap pages with dots). */
function TopCarousel() {
  const ref = useRef<HTMLDivElement>(null)
  // The last page you looked at, also after a restart (device-local setting).
  const saved = useStore.getState().settings.dashboardPage ?? 0
  const [page, setPage] = useState(saved)
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once, when the dashboard opens
  useLayoutEffect(() => {
    const el = ref.current
    if (el && saved > 0) el.scrollTo({ left: saved * el.clientWidth, behavior: 'instant' as ScrollBehavior })
  }, [])
  useEffect(() => {
    if (page !== (useStore.getState().settings.dashboardPage ?? 0)) useStore.getState().updateSettings({ dashboardPage: page })
  }, [page])
  const pages: [string, ComponentType][] = [
    [t('Weekly Nutrition'), WeeklyNutrition],
    [t('Energy Balance'), EnergyBalance],
    [t('Daily Nutrition'), DailyNutrition],
  ]
  const go = (i: number) => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: 'smooth' })
  return (
    <div>
      <div
        ref={ref}
        className="-mx-4 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {pages.map(([title, Page]) => (
          <section key={title} className="w-full shrink-0 snap-center px-4" aria-label={title}>
            <SectionTitle>{title}</SectionTitle>
            <Page />
          </section>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-2" role="tablist" aria-label={t('Dashboard pages')}>
        {pages.map(([title], i) => (
          <button
            key={title}
            role="tab"
            aria-selected={page === i}
            aria-label={title}
            onClick={() => go(i)}
            className={`h-2 w-2 rounded-full ${page === i ? 'bg-text' : 'bg-surface-3'}`}
          />
        ))}
      </div>
    </div>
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
    <div className="min-h-dvh pb-28">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-4 pb-2 pt-4">
          <h1 className="flex-1 text-[28px] font-black tracking-tight">{t('DASHBOARD')}</h1>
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
        <TopCarousel />

        <SectionTitle>{t('Insights & Analytics')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <InsightCard
            title={t('Expenditure')}
            subtitle={t('Last 7 days')}
            value={`${fmtE(s.baseTdee.at(-1))} ${eu()}`}
            onClick={() => openDetail('expenditure')}
          >
            <Sparkline values={last7(s.baseTdee)} color="var(--color-tdee)" dots />
          </InsightCard>
          <InsightCard
            title={t('Weight Trend')}
            subtitle={t('Last 7 days')}
            value={trendNow != null ? `${fmtW1(trendNow)} ${wu()}` : '–'}
            onClick={() => openDetail('weight')}
          >
            <Sparkline values={last7(s.trendWeight)} color="var(--color-trend)" dots />
          </InsightCard>
          <InsightCard
            title={t('Energy Balance')}
            subtitle={t('Last 7 days')}
            value={avgBalance == null ? '–' : t(avgBalance < 0 ? '{n} {unit}/day deficit' : '{n} {unit}/day surplus', { n: fmtE(Math.abs(avgBalance)) })}
          >
            <MiniBars values={balance.map((b) => b.balance)} color="var(--color-kcal)" zeroLine />
          </InsightCard>
          <InsightCard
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
                <span className="text-[11px] tabular-nums text-muted">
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
          </InsightCard>
        </div>

        <SectionTitle>{t('Habits')}</SectionTitle>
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

        <SectionTitle right={<SeeAll onClick={() => openDetail('nutrients')} />}>{t('Nutrition')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <InsightCard title={t('Protein')} subtitle={t('Today')} value={`${fmt1(totals.protein)} g`} onClick={() => openDetail('nutrient', 'protein')}>
            <div className="flex h-11 items-center">
              <div className="w-full">
                <Bar fraction={targets ? totals.protein / targets.proteinG : 0} color="var(--color-protein)" />
              </div>
            </div>
          </InsightCard>
          <NutrientCard nutrientKey="fiber" logs={logsToday} onClick={() => openDetail('nutrient', 'fiber')} />
          <NutrientCard nutrientKey="Sugars (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Sugars (g)')} />
          <InsightCard
            title={t('Calories')}
            subtitle={t('Today')}
            value={`${fmtE(totals.calories)} ${eu()}`}
            onClick={() => openDetail('nutrient', 'calories')}
          >
            <div className="flex h-11 items-center">
              <div className="w-full">
                <Bar fraction={targets ? totals.calories / targets.kcal : 0} color="var(--color-kcal)" />
              </div>
            </div>
          </InsightCard>
          <InsightCard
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
          </InsightCard>
          <NutrientCard nutrientKey="Sugars Added (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Sugars Added (g)')} />
          <NutrientCard nutrientKey="Saturated Fat (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Saturated Fat (g)')} />
          <NutrientCard nutrientKey="Leucine (g)" logs={logsToday} onClick={() => openDetail('nutrient', 'Leucine (g)')} />
        </div>

        <SectionTitle right={<SeeAll onClick={() => openDetail('body')} />}>{t('Body Metrics')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <InsightCard
            title={t('Scale Weight')}
            subtitle={t('Last 7 entries')}
            value={lastScale.length ? `${fmtW1(lastScale.at(-1))} ${wu()}` : '–'}
            onClick={() => openDetail('scale')}
          >
            <Sparkline values={lastScale} color="var(--color-carbs)" dots />
          </InsightCard>
          <InsightCard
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
          </InsightCard>
        </div>

        <SectionTitle>{t('General')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <InsightCard title={t('Steps')} subtitle={t('Last 7 days')} value={`${fmt0(steps.at(-1) ?? 0)} ${t('steps')}`} onClick={() => openDetail('steps')}>
            <MiniBars values={steps} color="var(--color-tdee)" />
          </InsightCard>
        </div>

        <SectionTitle>{t('More')}</SectionTitle>
        <section className="divide-y divide-line rounded-2xl bg-surface">
          {(
            [
              ['nutrition', t('Nutrition Data')],
              ['weights', t('Scale Weight')],
            ] as const
          ).map(([d, label]) => (
            <button
              key={d}
              onClick={() => openDetail(d)}
              className="flex w-full items-center justify-between px-4 py-4 text-left text-[15px] active:bg-surface-2"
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
