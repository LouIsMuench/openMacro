import { locale, t, type TKey } from '../i18n'
import { useMemo, useState, type ReactNode } from 'react'
import { DetailChart, Sparkline } from '../components/charts'
import { MonthList } from '../components/MonthList'
import { IconArrowDown, IconArrowRight, IconArrowUp, IconAxis, IconBack, IconBurger, IconChevron, IconScale } from '../components/icons'
import { aggregateAny, aggregateMean, bucketDates, interpolateGaps, RANGES, rangeStart, type Buckets, type Granularity, type RangeKey } from '../lib/analytics'
import { DEFAULT_EXPENDITURE_PARAMS } from '../lib/expenditure'
import { eu, fmt0, fmt1, fmtE, formatDate, kg1, roundE, signed, toEnergy, fmtW1, toW, wu } from '../lib/format'
import { CHANGE_WINDOWS, changeOver, expenditureBand, holdingStatus, rangeSummary, weightInsights } from '../lib/insights'
import type { ISODate } from '../lib/types'
import { projectionText, useGoalProjection, useSeries } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'

export function Screen({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const closeDetail = useUI((s) => s.closeDetail)
  return (
    <div className="min-h-dvh pb-28">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-2 py-3">
          <button className="rounded-full p-2" onClick={closeDetail} aria-label={t('Back')}>
            <IconBack width={26} height={26} />
          </button>
          <h1 className={`flex-1 text-center text-xl font-semibold ${action ? '' : 'pr-10'}`}>{title}</h1>
          {action}
        </div>
      </header>
      <main className="mx-auto max-w-xl">{children}</main>
    </div>
  )
}

export function Header({
  label,
  value,
  unit,
  diff,
  sub,
  right,
}: {
  label: [string, string]
  value: string
  unit: string
  diff: string
  sub: string
  right?: ReactNode
}) {
  return (
    <div className="px-5 pb-2">
      <div className="grid grid-cols-[1fr_1fr_auto] items-start">
        <div>
          <div className="text-[15px] text-muted">{label[0]}</div>
          <div className="text-[34px] font-semibold leading-tight tabular-nums">
            {value}
            <span className="ml-1 text-base font-normal">{unit}</span>
          </div>
        </div>
        <div>
          <div className="text-[15px] text-muted">{label[1]}</div>
          <div className="text-[34px] font-semibold leading-tight tabular-nums">
            {diff}
            {diff && <span className="ml-1 text-base font-normal">{unit}</span>}
          </div>
        </div>
        {right}
      </div>
      <div className="mt-1 text-[15px] text-muted">{sub}</div>
    </div>
  )
}

const GRANULARITY: { key: Granularity; short: string; label: TKey }[] = [
  { key: 'D', short: 'D', label: 'Day' },
  { key: 'W', short: 'W', label: 'Week' },
  { key: 'M', short: 'M', label: 'Month' },
]

/** Range chips + day/week/month menu (native select: works well on touch devices). */
export function ChartControls({ c }: { c: ReturnType<typeof useChartControls> }) {
  return (
    <div className="mx-4 mt-3 flex gap-2">
      <div className="segmented flex flex-1 rounded-full bg-surface-2 p-1" role="radiogroup" aria-label={t('Range')}>
        {RANGES.map((r) => (
          <button
            key={r.key}
            role="radio"
            aria-checked={c.range === r.key}
            onClick={() => c.setRange(r.key)}
            className={`flex-1 rounded-full py-2 text-[15px] font-medium ${c.range === r.key ? 'bg-text text-bg' : 'text-text'}`}
          >
            {r.key}
          </button>
        ))}
      </div>
      <label className="relative flex items-center gap-1 rounded-full bg-surface-2 px-4 text-[15px] font-medium">
        {GRANULARITY.find((g) => g.key === c.granularity)!.short}
        <IconChevron width={14} height={14} className="rotate-90" />
        <select
          className="absolute inset-0 cursor-pointer opacity-0"
          value={c.granularity}
          aria-label={t('Group by')}
          onChange={(e) => c.setGranularity(e.target.value as Granularity)}
        >
          {GRANULARITY.map((g) => (
            <option key={g.key} value={g.key}>
              {t(g.label)}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export function AxisButton({ c }: { c: ReturnType<typeof useChartControls> }) {
  return (
    <button
      onClick={() => c.setAxis(c.axis === 'fit' ? 'expanded' : 'fit')}
      aria-pressed={c.axis === 'expanded'}
      aria-label={c.axis === 'fit' ? t('Expand axis') : t('Fit axis')}
      className={`mt-2 grid h-12 w-12 place-items-center rounded-full ${c.axis === 'expanded' ? 'bg-text text-bg' : 'bg-surface-2'}`}
    >
      <IconAxis />
    </button>
  )
}

/** Label of a chart point for the hover header. */
export function bucketLabel(date: ISODate, g: Granularity): string {
  if (g === 'M') return formatDate(date, 'month')
  if (g === 'W') return t('Week of {date}', { date: formatDate(date, 'medium') })
  return formatDate(date, 'medium')
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mx-4 rounded-2xl bg-surface p-4">
      {title && <h3 className="mb-2 text-lg font-semibold">{title}</h3>}
      {children}
    </section>
  )
}

function Direction({ v, threshold, color }: { v: number | null; threshold: number; color: string }) {
  if (v == null) return <span className="text-muted">–</span>
  const [Icon, text] = Math.abs(v) < threshold ? [IconArrowRight, t('No change')] : v < 0 ? [IconArrowDown, t('Decrease')] : [IconArrowUp, t('Increase')]
  return (
    <span className="flex items-center gap-1.5 text-[14px]">
      <Icon width={16} height={16} style={{ color }} />
      {text}
    </span>
  )
}

function ChangesCard({
  title,
  values,
  color,
  unit,
  threshold,
  fmt,
}: {
  title: string
  values: (number | null)[]
  color: string
  unit: string
  threshold: number
  fmt(n: number): string
}) {
  return (
    <Card title={title}>
      <div className="divide-y divide-line">
        {CHANGE_WINDOWS.map((d) => {
          const c = changeOver(values, d)
          return (
            <div key={d} className="grid grid-cols-[64px_64px_1fr_auto] items-center gap-3 py-2.5 text-[15px]">
              <span className="text-muted">{t('{n}-day', { n: d })}</span>
              <div className="min-w-0 overflow-hidden">
                <Sparkline values={values.slice(-d - 1)} color={color} height={24} fill />
              </div>
              <span className="font-semibold tabular-nums">{c == null ? '–' : `${signed(Math.abs(c) < threshold ? 0 : c, fmt)} ${unit}`}</span>
              <Direction v={c} threshold={threshold} color={color} />
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/** "Data Sources" card linking to the data managers. */
export function DataSources({ sources }: { sources: ('nutrition' | 'weights')[] }) {
  const openDetail = useUI((s) => s.openDetail)
  const rows = { nutrition: [IconBurger, t('Nutrition Data')], weights: [IconScale, t('Scale Weight')] } as const
  return (
    <div>
      <h3 className="mx-5 mb-2 text-xl font-semibold">{t('Data Sources')}</h3>
      <section className="mx-4 divide-y divide-line rounded-2xl bg-surface">
        {sources.map((k) => {
          const [Icon, label] = rows[k]
          return (
            <button key={k} onClick={() => openDetail(k)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left active:bg-surface-2">
              <Icon width={22} height={22} />
              <span className="flex-1">
                <span className="block text-[15px] font-medium">{label}</span>
                <span className="block text-sm text-muted">{t('Manage data')}</span>
              </span>
              <IconChevron width={18} height={18} className="text-muted" />
            </button>
          )
        })}
      </section>
    </div>
  )
}

export function Tile({ value, unit, title, text }: { value: string; unit?: string; title: string; text: string }) {
  return (
    <div className="flex gap-4 py-3">
      <div className="grid h-[92px] w-[92px] shrink-0 place-items-center rounded-xl bg-surface-2 text-center">
        <div>
          <div className="text-2xl font-semibold tabular-nums">{value}</div>
          {unit && <div className="text-xs text-muted">{unit}</div>}
        </div>
      </div>
      <div>
        <div className="text-lg font-semibold">{title}</div>
        <p className="text-sm text-muted">{text}</p>
      </div>
    </div>
  )
}

/** Daily values, newest first, under month headings. */
export function DailyList({ rows }: { rows: { date: ISODate; value: string; right: ReactNode }[] }) {
  return (
    <MonthList
      rows={rows}
      render={(r) => (
        <div key={r.date} className="flex items-center justify-between px-4 py-3">
          <div>
            <div className="text-[16px] font-medium tabular-nums">{r.value}</div>
            <div className="text-sm text-muted">{formatDate(r.date, 'weekday')}</div>
          </div>
          <div className="text-sm">{r.right}</div>
        </div>
      )}
    />
  )
}

export function useChartControls(length: number) {
  const [range, setRange] = useState<RangeKey>('1M')
  const [granularity, setGranularity] = useState<Granularity>('D')
  const [axis, setAxis] = useState<'fit' | 'expanded'>('fit')
  const start = rangeStart(length, range)
  return { range, setRange, start, granularity, setGranularity, axis, setAxis }
}

export const useBuckets = (dates: ISODate[], g: Granularity): Buckets => useMemo(() => bucketDates(dates, g), [dates, g])

export function ExpenditureDetail() {
  const s = useSeries()
  const algorithm = useStore((st) => st.settings.algorithm)
  const c = useChartControls(s.grid.length)
  const { start, granularity: g } = c
  const [hover, setHover] = useState<number | null>(null)
  const band = useMemo(() => expenditureBand(s.baseTdee, s.raw, s.updated).map((b) => ({ lo: toEnergy(b.lo) ?? b.lo, hi: toEnergy(b.hi) ?? b.hi })), [s])
  // Chart, header and list in the chosen energy unit (data stays kcal).
  const dailyValues = s.baseTdee.slice(start).map((v) => toEnergy(v) ?? v)
  const dailyDates = s.grid.slice(start).map((d) => d.date)
  const sum = rangeSummary(dailyValues)
  // Chart points: per day, or averaged per week / month ("updated" if any day in the bucket updated).
  const b = useBuckets(dailyDates, g)
  const dates = b.dates
  const values = aggregateMean(dailyValues, b).map((v) => (v == null ? null : Math.round(v)))
  const updated = aggregateAny(s.updated.slice(start), b)
  const bandLo = aggregateMean(
    band.slice(start).map((x) => x.lo),
    b,
  )
  const bandHi = aggregateMean(
    band.slice(start).map((x) => x.hi),
    b,
  )
  const chartBand = bandLo.map((lo, i) => ({ lo: lo ?? 0, hi: bandHi[i] ?? 0 }))
  const holding = s.updated.length > 0 && !s.updated.at(-1)
  const hs = holdingStatus(s.grid, { ...DEFAULT_EXPENDITURE_PARAMS, ...algorithm })

  const rows = useMemo(
    () =>
      s.baseTdee
        .map((v, i) => ({
          date: s.grid[i].date,
          value: `${fmtE(v)} ${eu()}`,
          right: s.updated[i] ? (
            <span className="flex items-center gap-1.5 text-tdee">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-tdee" />
              {signed(toEnergy(v - (s.baseTdee[i - 1] ?? v)) ?? 0, fmt0)} {eu()}
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 border-2 border-tdee" />
              {t('Holding')}
            </span>
          ),
        }))
        .reverse(),
    [s],
  )

  return (
    <Screen title={t('Expenditure')}>
      {hover != null && dates[hover] ? (
        <Header
          label={[t('Expenditure'), t('Status')]}
          value={fmt0(values[hover])}
          unit={eu()}
          diff={updated[hover] ? t('Update') : t('Holding')}
          sub={bucketLabel(dates[hover], g)}
          right={<AxisButton c={c} />}
        />
      ) : (
        <Header
          label={[t('Average'), t('Difference')]}
          value={sum ? fmt0(sum.average) : '–'}
          unit={eu()}
          diff={sum ? signed(Math.round(sum.difference), fmt0) : '–'}
          right={<AxisButton c={c} />}
          sub={dailyDates.length ? `${formatDate(dailyDates[0], 'medium')} – ${formatDate(dailyDates.at(-1)!, 'medium')}` : ''}
        />
      )}
      <DetailChart
        dates={dates}
        band={chartBand}
        format={fmt0}
        minSpan={100}
        onHover={setHover}
        axis={c.axis}
        granularity={g}
        main={{ values, color: 'var(--color-tdee)', marker: (i) => (updated[i] ? 'hollow' : 'square') }}
      />
      <ChartControls c={c} />
      <div className="mx-4 mt-6 flex justify-around rounded-2xl bg-surface px-3 py-4 text-[15px]">
        <span className="flex items-center gap-2">
          <span className="h-3 w-5 rounded-sm bg-tdee/40" />
          {t('Range of uncertainty')}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-tdee" />
          {t('Expenditure')}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 border-2 border-tdee" />
          {t('Holding')}
        </span>
      </div>
      <h2 className="mx-5 mb-3 mt-8 text-2xl font-semibold">{t('Insights & Data')}</h2>
      <div className="space-y-4">
        <ChangesCard
          title={t('Expenditure Change')}
          values={s.baseTdee.map((v) => toEnergy(v))}
          color="var(--color-tdee)"
          unit={eu()}
          threshold={1}
          fmt={fmt0}
        />
        <DataSources sources={['nutrition', 'weights']} />
        <Card>
          <Tile
            value={fmtE(s.baseTdee.at(-1))}
            unit={eu()}
            title={t('Current Expenditure')}
            text={t('Your latest estimate of daily energy expenditure, based on trend weight and nutrition data.')}
          />
          <Tile
            value={holding ? t('Holding') : t('Update')}
            title={t('Current Strategy')}
            text={
              holding
                ? t(
                    'Holding protects the estimate from insufficient data. An update needs at least {needN} days with nutrition data in the last {window} days (currently {n}) and {needW} weigh-in (currently {w}), plus {needL} logged days within {long} days (currently {l}).',
                    {
                      needN: hs.needNutrition,
                      window: hs.windowDays,
                      n: hs.nutritionDays,
                      needW: hs.needWeighIns,
                      w: hs.weighIns,
                      needL: hs.needLong,
                      long: hs.longWindow,
                      l: hs.loggedLong,
                    },
                  )
                : t('The estimate is adjusted daily based on your latest data.')
            }
          />
        </Card>
        <DailyList rows={rows} />
      </div>
    </Screen>
  )
}

export function WeightDetail() {
  const s = useSeries()
  const c = useChartControls(s.grid.length)
  const { start, granularity: g } = c
  const [hover, setHover] = useState<number | null>(null)
  // Charts, headers and lists in the chosen unit (kg or lb); energy balance and insights are computed in kg.
  const trendShown = useMemo(() => s.trendWeight.map(toW), [s.trendWeight])
  const dailyTrend = trendShown.slice(start)
  const dailyDates = s.grid.slice(start).map((d) => d.date)
  const sum = rangeSummary(dailyTrend)
  const ins = weightInsights(s.trendWeight)
  const deficit = ins ? Math.round(ins.dailyEnergyBalance) : null
  const b = useBuckets(dailyDates, g)
  const dates = b.dates
  const trend = aggregateMean(dailyTrend, b)
  // Mean of the actual weigh-ins per bucket; drawn as a continuous line between them (like the reference UI).
  const scale = aggregateMean(
    s.grid.slice(start).map((d) => toW(d.scaleWeight)),
    b,
  )
  const scaleLine = interpolateGaps(scale)
  const goal = useGoalProjection()
  const goalText = goal ? projectionText(goal.projection) : null
  const target = useMemo(
    () =>
      goal?.goalWeight != null
        ? {
            value: toW(goal.goalWeight)!,
            color: 'var(--color-carbs)',
            label: `${t('Goal {n} {wu}', { n: fmtW1(goal.goalWeight) })}${goal.projection.status === 'on-track' && goalText ? ` · ${goalText}` : ''}`,
          }
        : undefined,
    [goal, goalText],
  )

  const rows = useMemo(
    () =>
      trendShown
        .map((v, i) => {
          const prev = trendShown[i - 1]
          const d = v != null && prev != null ? Math.round((v - prev) * 10) / 10 : 0
          return {
            date: s.grid[i].date,
            value: v != null ? `${fmt1(v)} ${wu()}` : '–',
            right: <Direction v={d} threshold={0.05} color="var(--color-trend)" />,
          }
        })
        .reverse(),
    [s, trendShown],
  )

  return (
    <Screen title={t('Weight Trend')}>
      {hover != null && dates[hover] ? (
        <Header
          label={[t('Trend'), t('Scale')]}
          value={trend[hover] != null ? kg1(trend[hover]) : '–'}
          unit={wu()}
          diff={scale[hover] != null ? kg1(scale[hover]) : '–'}
          sub={bucketLabel(dates[hover], g)}
          right={<AxisButton c={c} />}
        />
      ) : (
        <Header
          label={[t('Average'), t('Difference')]}
          value={sum ? kg1(sum.average) : '–'}
          unit={wu()}
          diff={sum ? signed(Math.round(sum.difference * 10) / 10, kg1) : '–'}
          right={<AxisButton c={c} />}
          sub={dailyDates.length ? `${formatDate(dailyDates[0], 'medium')} – ${formatDate(dailyDates.at(-1)!, 'medium')}` : ''}
        />
      )}
      <DetailChart
        dates={dates}
        format={(v) => fmt1(v)}
        minSpan={1}
        onHover={setHover}
        axis={c.axis}
        granularity={g}
        target={target}
        secondary={{ values: scaleLine, color: 'color-mix(in srgb, var(--color-trend) 55%, #5a3fb0)', width: 2 }}
        main={{ values: trend, color: 'var(--color-trend)', marker: () => 'hollow', width: 2 }}
      />
      <ChartControls c={c} />
      <div className="mx-4 mt-6 flex justify-around rounded-2xl bg-surface px-3 py-4 text-[15px]">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 rounded" style={{ background: 'color-mix(in srgb, var(--color-trend) 55%, #5a3fb0)' }} />
          {t('Scale weight')}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-trend" />
          {t('Trend weight')}
        </span>
      </div>
      <h2 className="mx-5 mb-3 mt-8 text-2xl font-semibold">{t('Insights & Data')}</h2>
      <div className="space-y-4">
        <ChangesCard title={t('Weight Change')} values={trendShown} color="var(--color-trend)" unit={wu()} threshold={0.05} fmt={fmt1} />
        <DataSources sources={['weights']} />
        {ins && (
          <Card>
            <Tile
              value={fmtW1(ins.current)}
              unit={wu()}
              title={t('Current Weight')}
              text={t('Estimate of your true weight, smoothed for daily fluctuations.')}
            />
            <Tile
              value={signed(Math.round(toW(ins.weeklyChange)! * 100) / 100, (n) =>
                n.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
              )}
              unit={t('{wu} per week')}
              title={t('Weekly Change')}
              text={t('Typical weekly weight change over the last three weeks.')}
            />
            <Tile
              value={deficit != null ? signed(roundE(deficit), fmt0) : '–'}
              unit={t('{unit} per day')}
              title={deficit != null && deficit > 0 ? t('Energy Surplus') : t('Energy Deficit')}
              text={t('Estimated average daily deficit or surplus, derived from your weight change over the last three weeks.')}
            />
            <Tile
              value={fmtW1(ins.projection30)}
              unit={wu()}
              title={t('30-Day Projection')}
              text={t('Your projected weight in 30 days at the current rate.')}
            />
            {goal?.projection.status === 'on-track' && (
              <Tile
                value={formatDate(goal.projection.date, 'medium')}
                unit=""
                title={t('Goal Date')}
                text={t('When your trend weight reaches {goal} {wu} at your planned rate of {rate} {wu} per week.', {
                  goal: fmtW1(goal.goalWeight!),
                  rate: toW(goal.projection.kgPerWeek)!.toLocaleString(locale(), { maximumFractionDigits: 2 }),
                })}
              />
            )}
          </Card>
        )}
        <DailyList rows={rows} />
      </div>
    </Screen>
  )
}
