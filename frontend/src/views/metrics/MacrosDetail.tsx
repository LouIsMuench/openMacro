import { useState, type ReactNode } from 'react'
import { t, type TKey } from '../../i18n'
import { BarChart } from '../../components/BarCharts'
import { MonthList } from '../../components/MonthList'
import { aggregateMean } from '../../lib/analytics'
import { hasValidCalories } from '../../lib/cleaning'
import { fmt0, formatDate, toEnergy } from '../../lib/format'
import { macroKcal } from '../../lib/metrics'
import type { DayLog } from '../../lib/types'
import { useSeries } from '../../store/selectors'
import { AxisButton, bucketLabel, ChartControls, Screen, useBuckets, useChartControls } from '../Details'
import { avgOf, Legend, MACROS, range, swatch } from './shared'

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
