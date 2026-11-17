import { useMemo, useState, type ReactNode } from 'react'
import { t, type TKey } from '../../i18n'
import { nutrientLabel } from '../../i18n/nutrients'
import { BarChart } from '../../components/BarCharts'
import { MonthList } from '../../components/MonthList'
import { aggregateMean } from '../../lib/analytics'
import { todayISO } from '../../lib/dates'
import { logsByDate } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtAmount, fmtE, formatDate, toEnergy } from '../../lib/format'
import { pctOfTarget, topContributors } from '../../lib/metrics'
import { nutrientByKey, nutrientTarget, sumNutrient, type ResolvedTarget } from '../../lib/nutrients'
import { useNutrientContext, useSeries, useTargetsFor } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { GROUP_COLOR } from '../../components/nutrientColors'
import { TargetBar } from '../Nutrients'
import { avgOf } from '../../lib/insights'
import {
  AxisButton,
  bucketLabel,
  Card,
  ChartControls,
  Header,
  Legend,
  type MacroKey,
  MACROS,
  range,
  Screen,
  swatch,
  useBuckets,
  useChartControls,
} from './shared'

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
          <h2 className="mx-5 mb-3 mt-8 text-section font-semibold">{t('About {name}', { name: label })}</h2>
          <Card>
            <p className="text-body leading-relaxed">{t(ABOUT[key]!)}</p>
          </Card>
        </>
      )}
      <h2 className="mx-5 mb-3 mt-8 text-section font-semibold">{t('{name} Today', { name: label })}</h2>
      <Card>
        <div className="mb-1.5 flex items-baseline justify-between text-body" data-testid="nutrient-today">
          <span>{label}</span>
          <span className="tabular-nums">
            {todayRow?.amount != null ? fmtV(todayRow.amount) : '–'}
            {todayRow?.target ? ` / ${fmtV(todayRow.target.value)}` : ''} {unit}
          </span>
          <span className="tabular-nums text-muted">
            {todayRow?.amount != null && todayRow.target ? `${pctOfTarget(todayRow.amount, todayRow.target.value)} %` : ''}
          </span>
        </div>
        <TargetBar amount={todayRow?.amount ?? 0} target={todayRow?.target ?? null} color={color} />
        {top.length > 0 && (
          <>
            <h3 className="mb-1 mt-4 text-body font-semibold">{t('Top {n} Contributors', { n: top.length })}</h3>
            <ul className="divide-y divide-line">
              {top.map((x) => (
                <li key={x.name} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-body">{x.name}</span>
                    <span className="text-label text-muted">{key === 'calories' ? `${fmtE(x.amount)} ${eu()}` : `${fmt1(x.amount)} ${unit}`}</span>
                  </span>
                  <span className="text-body tabular-nums">{Math.round(x.share * 100)} %</span>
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
              <div className="mb-1.5 flex items-baseline justify-between text-body">
                <span className="font-medium">{formatDate(r.date, 'weekday')}</span>
                <span className="tabular-nums">
                  {fmtV(r.amount!)}
                  {r.target ? ` / ${fmtV(r.target.value)}` : ''} {unit}
                </span>
                <span className="w-12 text-right tabular-nums text-muted">{r.target ? `${pctOfTarget(r.amount!, r.target.value)} %` : ''}</span>
              </div>
              <TargetBar amount={r.amount!} target={r.target} color={color} />
            </div>
          )}
        />
      </div>
    </Screen>
  )
}
