import { locale, t } from '../i18n'
import { useMemo, useState, type ReactNode } from 'react'
import { DetailChart, Sparkline } from '../components/charts'
import { MonthList } from '../components/MonthList'
import { IconArrowDown, IconArrowRight, IconArrowUp } from '../components/icons'
import { aggregateAny, aggregateMean, interpolateGaps } from '../lib/analytics'
import { DEFAULT_EXPENDITURE_PARAMS } from '../lib/expenditure'
import { eu, fmt0, fmt1, fmtE, formatDate, kg1, roundE, signed, toEnergy, fmtW1, toW, wu } from '../lib/format'
import { CHANGE_WINDOWS, changeOver, expenditureBand, holdingStatus, rangeSummary, weightInsights } from '../lib/insights'
import type { ISODate } from '../lib/types'
import { projectionText, useGoalProjection, useSeries } from '../store/selectors'
import { useStore } from '../store/useStore'
import { AxisButton, bucketLabel, Card, ChartControls, DataSources, Header, range, Screen, Tile, useBuckets, useChartControls } from './metrics/shared'

// The shared scaffolding lives in ./metrics/shared; re-exported here until the importers are moved (Paket 32).
export { AxisButton, bucketLabel, Card, ChartControls, DataSources, Header, Screen, Tile, useBuckets, useChartControls } from './metrics/shared'

function Direction({ v, threshold, color }: { v: number | null; threshold: number; color: string }) {
  if (v == null) return <span className="text-muted">–</span>
  const [Icon, text] = Math.abs(v) < threshold ? [IconArrowRight, t('No change')] : v < 0 ? [IconArrowDown, t('Decrease')] : [IconArrowUp, t('Increase')]
  return (
    <span className="flex items-center gap-1.5 text-body">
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
            <div key={d} className="grid grid-cols-[64px_64px_1fr_auto] items-center gap-3 py-2.5 text-body">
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

/** Daily values, newest first, under month headings. */
function DailyList({ rows }: { rows: { date: ISODate; value: string; right: ReactNode }[] }) {
  return (
    <MonthList
      rows={rows}
      render={(r) => (
        <div key={r.date} className="flex items-center justify-between px-4 py-3">
          <div>
            <div className="text-body font-medium tabular-nums">{r.value}</div>
            <div className="text-label text-muted">{formatDate(r.date, 'weekday')}</div>
          </div>
          <div className="text-body">{r.right}</div>
        </div>
      )}
    />
  )
}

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
  const hs = holdingStatus(s.grid, { ...DEFAULT_EXPENDITURE_PARAMS, ...algorithm }, s.updated)
  const holding = !hs.canUpdate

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
          sub={range(dailyDates)}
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
      <div className="mx-4 mt-6 flex justify-around rounded-card bg-surface px-3 py-4 text-body">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-tdee/40" aria-hidden />
          {t('Range of uncertainty')}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full bg-tdee" aria-hidden />
          {t('Expenditure')}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-tdee bg-surface" aria-hidden />
          {t('Holding')}
        </span>
      </div>
      <h2 className="mx-5 mb-3 mt-8 text-section font-semibold">{t('Insights & Data')}</h2>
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
  // Mean of the actual weigh-ins per bucket, drawn as one continuous line between them (gaps are bridged).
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
            color: 'var(--color-accent)',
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
    <Screen title={t('Trend weight')}>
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
          sub={range(dailyDates)}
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
        secondary={{ values: scaleLine, color: 'var(--color-muted)', width: 2 }}
        main={{ values: trend, color: 'var(--color-trend)' }}
      />
      <ChartControls c={c} />
      <div className="mx-4 mt-6 flex justify-around rounded-card bg-surface px-3 py-4 text-body">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: 'var(--color-muted)' }} aria-hidden />
          {t('Scale weight')}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full bg-trend" aria-hidden />
          {t('Trend weight')}
        </span>
      </div>
      <h2 className="mx-5 mb-3 mt-8 text-section font-semibold">{t('Insights & Data')}</h2>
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
