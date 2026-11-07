import { useMemo, useState, type ReactNode } from 'react'
import { t, type TKey } from '../i18n'
import { nutrientLabel } from '../i18n/nutrients'
import { BarChart, WaterfallChart } from '../components/BarCharts'
import { DetailChart } from '../components/charts'
import { IconChevronLeft, IconChevronRight, IconPencil, IconPlus } from '../components/icons'
import { MonthList } from '../components/MonthList'
import { Segmented } from '../components/Segmented'
import { aggregateMean, interpolateGaps } from '../lib/analytics'
import { hasValidCalories } from '../lib/cleaning'
import { daysBetween, todayISO } from '../lib/dates'
import { logsByDate } from '../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, formatDate, kg1, signed, toEnergy } from '../lib/format'
import { projectedEndDate } from '../lib/goalPlan'
import { rangeSummary } from '../lib/insights'
import { currentStreak, goalWaterfall, macroKcal, monthGrid, topContributors, yearGrid } from '../lib/metrics'
import { nutrientByKey, nutrientTarget, sumNutrient, type ResolvedTarget } from '../lib/nutrients'
import type { DayLog, ISODate } from '../lib/types'
import { useNutrientContext, useSeries, useTargetsFor } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { AxisButton, bucketLabel, Card, ChartControls, DataSources, Header, Screen, Tile, useBuckets, useChartControls } from './Details'
import { fmtAmount, GROUP_COLOR, TargetBar } from './Nutrients'

const MACROS = {
  calories: { label: 'Calories', color: 'var(--color-kcal)', target: 'kcal' },
  protein: { label: 'Protein', color: 'var(--color-protein)', target: 'proteinG' },
  fat: { label: 'Fat', color: 'var(--color-fat)', target: 'fatG' },
  carbs: { label: 'Carbs', color: 'var(--color-carbs)', target: 'carbsG' },
} as const satisfies Record<string, { label: TKey; color: string; target: string }>
type MacroKey = keyof typeof MACROS

const ABOUT: Partial<Record<string, TKey>> = {
  calories:
    'Calories measure the energy in food. Over weeks, eating more than you expend adds weight and eating less loses it; the coach sets your target from your measured expenditure.',
  protein:
    'Protein supplies the building blocks your body uses to repair and build tissue, including muscle. A high intake helps keep muscle while losing weight and keeps you full.',
  fat: 'Fat provides energy, essential fatty acids and helps absorb vitamins A, D, E and K. A minimum amount supports hormone health.',
  carbs: 'Carbohydrates are the body’s preferred fuel for intense activity. In the coached program they make up the calories left after protein and fat.',
  fiber:
    'Fiber is the part of plant foods you can’t digest. It slows digestion, adds to satiety and feeds the bacteria in your gut; most people eat less than recommended.',
}

const avgOf = (v: (number | null)[]) => {
  const x = v.filter((n): n is number => n != null)
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null
}
const range = (dates: ISODate[]) => (dates.length ? `${formatDate(dates[0], 'medium')} – ${formatDate(dates.at(-1)!, 'medium')}` : '')

function Legend({ items }: { items: [ReactNode, string][] }) {
  return (
    <div className="mx-4 mt-6 flex flex-wrap justify-around gap-3 rounded-2xl bg-surface px-3 py-4 text-[15px]">
      {items.map(([mark, label]) => (
        <span key={label} className="flex items-center gap-2">
          {mark}
          {label}
        </span>
      ))}
    </div>
  )
}
const swatch = (color: string, opacity = 1) => <span className="h-3 w-3 rounded-sm" style={{ background: color, opacity }} />
const dash = (color: string) => <span className="h-0.5 w-4 rounded" style={{ background: color }} />

// ---------------------------------------------------------------- one nutrient

/** Protein, fat, carbs, calories or a micronutrient over time: intake bars, target, today's top foods, daily list. */
export function NutrientDetail() {
  const key = useUI((s) => s.detailKey) ?? 'protein'
  const s = useSeries()
  const foodLogs = useStore((st) => st.foodLogs)
  const targetsFor = useTargetsFor()
  const { ctx } = useNutrientContext()
  const c = useChartControls(s.grid.length)
  const [hover, setHover] = useState<number | null>(null)
  const today = todayISO()
  const byDate = useMemo(() => logsByDate(foodLogs), [foodLogs])
  const macro = key in MACROS ? MACROS[key as MacroKey] : null
  const def = macro ? null : nutrientByKey(key)
  const label = macro ? t(macro.label) : def ? nutrientLabel(def) : key
  const unit = key === 'calories' ? eu() : def?.unit === 'mcg' ? 'µg' : (def?.unit ?? 'g')
  const color = macro?.color ?? (def ? GROUP_COLOR[def.group] : 'var(--color-carbs)')

  // Per day: intake and reference value.
  const daily = useMemo(
    () =>
      s.grid.map((d) => {
        let amount: number | null
        let target: ResolvedTarget | null
        if (macro) {
          const raw = d[key as MacroKey]
          amount = raw == null ? null : key === 'calories' ? toEnergy(raw) : raw
          const tg = targetsFor(d.date)
          const tv = tg ? tg[macro.target] : null
          target = tv == null ? null : { kind: 'min', value: key === 'calories' ? (toEnergy(tv) ?? tv) : tv }
        } else {
          const logs = byDate.get(d.date)
          const sum = logs?.length ? sumNutrient(logs, key) : null
          amount = sum && sum.coverage > 0 ? sum.amount : null
          const tg = targetsFor(d.date)
          target = def ? nutrientTarget(def, { ...ctx, kcal: tg?.kcal ?? ctx.kcal }) : null
        }
        return { date: d.date, amount, target }
      }),
    [s.grid, byDate, key, macro, def, ctx, targetsFor],
  )
  const slice = daily.slice(c.start)
  const dailyDates = slice.map((d) => d.date)
  const b = useBuckets(dailyDates, c.granularity)
  const values = aggregateMean(
    slice.map((d) => d.amount),
    b,
  )
  const target = aggregateMean(
    slice.map((d) => d.target?.value ?? null),
    b,
  )
  // Reference range: at least the target (minimums), or up to it (limits).
  const band = target.map((v) => (v == null || macro ? null : def?.target?.kind === 'max' ? { lo: 0, hi: v } : { lo: v, hi: Number.POSITIVE_INFINITY }))
  const avg = avgOf(slice.map((d) => d.amount))
  const fmtV = (v: number) => (key === 'calories' ? fmt0(v) : fmtAmount(v, def?.unit ?? 'g').replace(/\s*\S+$/, ''))

  const todayRow = daily.find((d) => d.date === today)
  const top = topContributors(byDate.get(today) ?? [], key === 'calories' ? 'calories' : key)
  const rows = daily.filter((d) => d.amount != null).reverse()

  return (
    <Screen title={label}>
      <Header
        label={[hover != null ? label : t('Average'), hover != null ? t('Target') : '']}
        value={hover != null ? (values[hover] != null ? fmtV(values[hover]!) : '–') : avg != null ? fmtV(avg) : '–'}
        unit={unit}
        diff={hover != null && target[hover] != null ? fmtV(target[hover]!) : ''}
        sub={hover != null && b.dates[hover] ? bucketLabel(b.dates[hover], c.granularity) : range(dailyDates)}
        right={<AxisButton c={c} />}
      />
      <BarChart
        dates={b.dates}
        stacks={[{ values, color }]}
        target={target}
        band={band}
        format={fmt0}
        onHover={setHover}
        axis={c.axis}
        granularity={c.granularity}
      />
      <ChartControls c={c} />
      <Legend
        items={[
          [swatch(color), t('Intake')],
          [dash('var(--color-text)'), t('Target')],
          ...(macro || !def?.target ? [] : ([[swatch(color, 0.35), t('Range')]] as [ReactNode, string][])),
        ]}
      />
      {ABOUT[key] && (
        <>
          <h2 className="mx-5 mb-3 mt-8 text-2xl font-semibold">{t('About {name}', { name: label })}</h2>
          <Card>
            <p className="text-[15px] leading-relaxed">{t(ABOUT[key]!)}</p>
          </Card>
        </>
      )}
      <h2 className="mx-5 mb-3 mt-8 text-2xl font-semibold">{t('{name} Today', { name: label })}</h2>
      <Card>
        <div className="mb-1.5 flex items-baseline justify-between text-[15px]" data-testid="nutrient-today">
          <span>{label}</span>
          <span className="tabular-nums">
            {todayRow?.amount != null ? fmtV(todayRow.amount) : '–'}
            {todayRow?.target ? ` / ${fmtV(todayRow.target.value)}` : ''} {unit}
          </span>
          <span className="tabular-nums text-muted">
            {todayRow?.amount != null && todayRow.target ? `${Math.round((todayRow.amount / todayRow.target.value) * 100)} %` : ''}
          </span>
        </div>
        <TargetBar amount={todayRow?.amount ?? 0} target={todayRow?.target ?? null} color={color} />
        {top.length > 0 && (
          <>
            <h3 className="mb-1 mt-4 text-sm font-semibold">{t('Top {n} Contributors', { n: top.length })}</h3>
            <ul className="divide-y divide-line">
              {top.map((x) => (
                <li key={x.name} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px]">{x.name}</span>
                    <span className="text-sm text-muted">{key === 'calories' ? `${fmtE(x.amount)} ${eu()}` : `${fmt1(x.amount)} ${unit}`}</span>
                  </span>
                  <span className="text-sm tabular-nums">{Math.round(x.share * 100)} %</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <div className="mt-8">
        <MonthList
          rows={rows}
          render={(r) => (
            <div key={r.date} className="px-4 py-3">
              <div className="mb-1.5 flex items-baseline justify-between text-[15px]">
                <span className="font-medium">{formatDate(r.date, 'weekday')}</span>
                <span className="tabular-nums">
                  {fmtV(r.amount!)}
                  {r.target ? ` / ${fmtV(r.target.value)}` : ''} {unit}
                </span>
                <span className="w-12 text-right tabular-nums text-muted">{r.target ? `${Math.round((r.amount! / r.target.value) * 100)} %` : ''}</span>
              </div>
              <TargetBar amount={r.amount!} target={r.target} color={color} />
            </div>
          )}
        />
      </div>
    </Screen>
  )
}

// ---------------------------------------------------------------- macros

const MACRO_STACK = [
  ['protein', 'var(--color-protein)', 'Protein'],
  ['fat', 'var(--color-fat)', 'Fat'],
  ['carbs', 'var(--color-carbs)', 'Carbs'],
  ['other', 'var(--color-kcal)', 'Other'],
] as const satisfies readonly (readonly [string, string, TKey])[]

/** Calories split into protein, fat, carbs and the rest (alcohol), stacked per day / week / month. */
export function MacrosDetail() {
  const s = useSeries()
  const c = useChartControls(s.grid.length)
  const [hover, setHover] = useState<number | null>(null)
  const slice = s.grid.slice(c.start)
  const dates = slice.map((d) => d.date)
  const b = useBuckets(dates, c.granularity)
  const logged = (d: DayLog) => hasValidCalories(d)
  const split = slice.map((d) => (logged(d) ? macroKcal(d) : null))
  const stacks = MACRO_STACK.map(([k, color]) => ({
    color,
    values: aggregateMean(
      split.map((x) => (x ? (toEnergy(x[k]) ?? 0) : null)),
      b,
    ),
  }))
  const grams = (k: 'protein' | 'fat' | 'carbs', i?: number) => {
    const v =
      i == null
        ? avgOf(slice.filter(logged).map((d) => d[k]))
        : aggregateMean(
            slice.map((d) => (logged(d) ? d[k] : null)),
            b,
          )[i]
    return v == null ? '–' : fmt0(v)
  }
  const rows = s.grid.filter(logged).reverse()

  return (
    <Screen title={t('Macros')}>
      <div className="px-5 pb-2">
        <div className="grid grid-cols-[1fr_1fr_1fr_auto] items-start">
          {(['protein', 'fat', 'carbs'] as const).map((k) => (
            <div key={k}>
              <div className="text-[15px] text-muted">{t(MACROS[k].label)}</div>
              <div className="text-[30px] font-semibold leading-tight tabular-nums">
                {grams(k, hover ?? undefined)}
                <span className="ml-1 text-base font-normal">g</span>
              </div>
            </div>
          ))}
          <AxisButton c={c} />
        </div>
        <div className="mt-1 text-[15px] text-muted">{hover != null && b.dates[hover] ? bucketLabel(b.dates[hover], c.granularity) : range(dates)}</div>
      </div>
      <BarChart dates={b.dates} stacks={stacks} format={fmt0} onHover={setHover} axis={c.axis} granularity={c.granularity} />
      <ChartControls c={c} />
      <Legend items={MACRO_STACK.map(([, color, label]) => [swatch(color), t(label)] as [ReactNode, string])} />
      <div className="mt-8">
        <MonthList
          rows={rows}
          render={(d) => {
            const m = macroKcal(d)
            const total = m.protein + m.fat + m.carbs + m.other || 1
            const pct = (v: number) => Math.round((v / total) * 100)
            return (
              <div key={d.date} className="px-4 py-3">
                <div className="mb-1.5 flex items-baseline justify-between text-[15px]">
                  <span className="font-medium">{formatDate(d.date, 'weekday')}</span>
                  <span className="text-sm tabular-nums">
                    {pct(m.protein)}% {t('P')} • {pct(m.fat)}% {t('F')} • {pct(m.carbs)}% {t('C')}
                  </span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-surface-3">
                  {MACRO_STACK.map(([k, color]) => (
                    <span key={k} style={{ width: `${(m[k] / total) * 100}%`, background: color }} />
                  ))}
                </div>
              </div>
            )
          }}
        />
      </div>
    </Screen>
  )
}

// ---------------------------------------------------------------- steps

const SourceBadge = ({ health }: { health: boolean }) => (
  <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${health ? 'bg-kcal/20 text-kcal' : 'bg-surface-2 text-muted'}`}>
    {health ? t('Health Connect') : t('Manual / import')}
  </span>
)

export function StepsDetail() {
  const s = useSeries()
  const c = useChartControls(s.grid.length)
  const [hover, setHover] = useState<number | null>(null)
  const slice = s.grid.slice(c.start)
  const dates = slice.map((d) => d.date)
  const b = useBuckets(dates, c.granularity)
  const values = aggregateMean(
    slice.map((d) => d.steps),
    b,
  )
  const avg = avgOf(slice.map((d) => d.steps))
  const rows = s.grid.filter((d) => d.steps != null).reverse()
  return (
    <Screen title={t('Steps')}>
      <Header
        label={[hover != null ? t('Steps') : t('Average'), '']}
        value={hover != null ? (values[hover] != null ? fmt0(values[hover]) : '–') : avg != null ? fmt0(avg) : '–'}
        unit={t('steps')}
        diff=""
        sub={hover != null && b.dates[hover] ? bucketLabel(b.dates[hover], c.granularity) : range(dates)}
        right={<AxisButton c={c} />}
      />
      <BarChart dates={b.dates} stacks={[{ values, color: 'var(--color-tdee)' }]} format={fmt0} onHover={setHover} axis={c.axis} granularity={c.granularity} />
      <ChartControls c={c} />
      <Legend items={[[swatch('var(--color-tdee)'), t('Steps')]]} />
      <div className="mt-8">
        <MonthList
          rows={rows}
          render={(d) => (
            <div key={d.date} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-[16px] font-medium tabular-nums">
                  {fmt0(d.steps)} {t('steps')}
                </div>
                <div className="text-sm text-muted">{formatDate(d.date, 'weekday')}</div>
              </div>
              <SourceBadge health={d.sources?.steps === 'health'} />
            </div>
          )}
        />
      </div>
    </Screen>
  )
}

// ---------------------------------------------------------------- scale weight

function EditButton({ label, onClick }: { label: string; onClick(): void }) {
  return (
    <button className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2" aria-label={label} onClick={onClick}>
      <IconPencil width={16} height={16} />
    </button>
  )
}

/** Weigh-ins (not the trend): line through the weigh-ins, average and change, and every weigh-in to edit. */
export function ScaleDetail() {
  const s = useSeries()
  const c = useChartControls(s.grid.length)
  const [hover, setHover] = useState<number | null>(null)
  const { openWeight } = useUI.getState()
  const slice = s.grid.slice(c.start)
  const dates = slice.map((d) => d.date)
  const b = useBuckets(dates, c.granularity)
  const scale = aggregateMean(
    slice.map((d) => d.scaleWeight),
    b,
  )
  const sum = rangeSummary(interpolateGaps(slice.map((d) => d.scaleWeight)))
  const rows = s.grid.filter((d) => d.scaleWeight != null).reverse()
  return (
    <Screen
      title={t('Scale Weight')}
      action={
        <button className="rounded-full p-2" onClick={() => openWeight()} aria-label={t('Add weigh-in')}>
          <IconPlus width={26} height={26} />
        </button>
      }
    >
      {hover != null && b.dates[hover] ? (
        <Header
          label={[t('Scale weight'), '']}
          value={scale[hover] != null ? kg1(scale[hover]) : '–'}
          unit="kg"
          diff=""
          sub={bucketLabel(b.dates[hover], c.granularity)}
          right={<AxisButton c={c} />}
        />
      ) : (
        <Header
          label={[t('Average'), t('Difference')]}
          value={sum ? kg1(sum.average) : '–'}
          unit="kg"
          diff={sum ? signed(Math.round(sum.difference * 10) / 10, kg1) : '–'}
          sub={range(dates)}
          right={<AxisButton c={c} />}
        />
      )}
      <DetailChart
        dates={b.dates}
        format={(v) => fmt1(v)}
        minSpan={1}
        onHover={setHover}
        axis={c.axis}
        granularity={c.granularity}
        main={{ values: interpolateGaps(scale), color: 'var(--color-carbs)', marker: (i) => (scale[i] != null ? 'hollow' : null), width: 2 }}
      />
      <ChartControls c={c} />
      <Legend items={[[<span key="m" className="h-2.5 w-2.5 rounded-full border-2 border-carbs" />, t('Scale weight')]]} />
      <div className="mt-8 space-y-4">
        <DataSources sources={['weights']} />
        <MonthList
          rows={rows}
          render={(d) => (
            <div key={d.date} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1">
                <div className="text-[16px] font-medium tabular-nums">
                  {kg1(d.scaleWeight)} kg
                  {d.fatPercent != null && <span className="ml-2 text-muted">{fmt1(d.fatPercent)} %</span>}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted">
                  {formatDate(d.date, 'weekday')}
                  {d.sources?.scaleWeight === 'health' && <SourceBadge health />}
                </div>
              </div>
              <EditButton label={t('Edit weigh-in {date}', { date: formatDate(d.date, 'medium') })} onClick={() => openWeight(d.date)} />
            </div>
          )}
        />
      </div>
    </Screen>
  )
}

// ---------------------------------------------------------------- goal progress

export function GoalDetail() {
  const s = useSeries()
  const goals = useStore((st) => st.goals)
  const goal = goals.at(-1)
  const [mode, setMode] = useState<'scale' | 'trend'>('scale')
  const today = todayISO()
  const dates = useMemo(() => s.grid.map((d) => d.date), [s.grid])
  const values = mode === 'scale' ? s.grid.map((d) => d.scaleWeight) : s.trendWeight
  const color = mode === 'scale' ? 'var(--color-carbs)' : 'var(--color-trend)'
  const wf = goal?.goalWeight != null ? goalWaterfall(dates, values, goal.start, goal.goalWeight) : null
  const latest = [...values].reverse().find((v) => v != null) ?? null
  const eta = goal?.goalWeight != null && latest != null ? projectedEndDate(latest, goal.goalWeight, goal.rate, today) : null

  return (
    <Screen title={t('Goal Progress')}>
      <div className="mx-4 mb-3">
        <Segmented
          label={t('Weight')}
          stretch
          value={mode}
          onChange={setMode}
          options={[
            ['scale', t('Scale Weight')],
            ['trend', t('Trend Weight')],
          ]}
        />
      </div>
      {!goal || goal.goalWeight == null ? (
        <div className="mx-4 rounded-2xl bg-surface p-4 text-[15px]">
          <p className="mb-3">{t('Set a goal weight to see your progress week by week.')}</p>
          <button className="btn btn-primary w-full !rounded-full" onClick={() => useUI.getState().openSheet('goal')}>
            {t('Set goal weight')}
          </button>
        </div>
      ) : (
        <>
          <div className="px-5 pb-2">
            <div className="text-[15px] text-muted">{t('Distance')}</div>
            <div className="text-[34px] font-semibold leading-tight tabular-nums" data-testid="goal-distance">
              {wf ? fmt1(wf.current) : '–'}
              <span className="ml-1 text-base font-normal">kg</span>
            </div>
            <div className="text-[15px] text-muted">
              {formatDate(goal.start, 'medium')} – {t('Today')}
            </div>
          </div>
          {wf ? (
            <WaterfallChart wf={wf} color={color} direction={goal.goalWeight < goal.startWeight ? 'lose' : 'gain'} />
          ) : (
            <p className="mx-5 py-10 text-center text-sm text-muted">{t('No data yet')}</p>
          )}
          <Legend
            items={[
              [swatch(color), t('Away')],
              [swatch(`color-mix(in srgb, ${color} 45%, #000)`), t('Towards')],
            ]}
          />
          <h2 className="mx-5 mb-3 mt-8 text-2xl font-semibold">{t('Insights & Data')}</h2>
          <Card>
            <Tile value={fmt1(goal.goalWeight)} unit="kg" title={t('Target Weight')} text={t('The target you selected for this goal.')} />
            <Tile
              value={String(daysBetween(goal.start, today))}
              unit={daysBetween(goal.start, today) === 1 ? t('day') : t('days')}
              title={t('Duration')}
              text={t('The number of days you have been pursuing your current goal.')}
            />
            <Tile
              value={eta ? formatDate(eta, 'short') : '–'}
              unit={eta ? eta.slice(0, 4) : ''}
              title={t('Optimistic ETA')}
              text={
                mode === 'scale'
                  ? t('When you would reach your goal if you achieve and keep your planned rate, based on scale weight.')
                  : t('When you would reach your goal if you achieve and keep your planned rate, based on trend weight.')
              }
            />
          </Card>
        </>
      )}
    </Screen>
  )
}

// ---------------------------------------------------------------- habits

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
    kind === 'weighins' ? (todayDay?.scaleWeight != null ? `${kg1(todayDay.scaleWeight)}` : '–') : todayDay?.calories != null ? fmtE(todayDay.calories) : '–'
  const monthName = (m: number) => formatDate(`2026-${String(m).padStart(2, '0')}-15`, 'month').replace(/\s*\d{4}$/, '')
  const weekdayNames = monthGrid(2026, 11)[1].map((c) => formatDate(c.date, 'dayName'))

  return (
    <Screen title={t(h.title)}>
      <div className="grid grid-cols-2 px-5 pb-3">
        <div>
          <div className="text-[15px] text-muted">{t('Today')}</div>
          <div className="text-[34px] font-semibold leading-tight tabular-nums">
            {todayValue}
            <span className="ml-1 text-base font-normal">{kind === 'weighins' ? 'kg' : eu()}</span>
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
