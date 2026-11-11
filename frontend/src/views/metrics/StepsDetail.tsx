import { useState } from 'react'
import { t } from '../../i18n'
import { BarChart } from '../../components/BarCharts'
import { MonthList } from '../../components/MonthList'
import { aggregateMean } from '../../lib/analytics'
import { fmt0, formatDate } from '../../lib/format'
import { useSeries } from '../../store/selectors'
import { AxisButton, bucketLabel, ChartControls, Header, Screen, useBuckets, useChartControls } from '../Details'
import { avgOf, Legend, range, SourceBadge, swatch } from './shared'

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
      <BarChart dates={b.dates} stacks={[{ values, color: 'var(--color-muted)' }]} format={fmt0} onHover={setHover} axis={c.axis} granularity={c.granularity} />
      <ChartControls c={c} />
      <Legend items={[[swatch('var(--color-muted)'), t('Steps')]]} />
      <div className="mt-8">
        <MonthList
          rows={rows}
          render={(d) => (
            <div key={d.date} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-body font-medium tabular-nums">
                  {fmt0(d.steps)} {t('steps')}
                </div>
                <div className="text-label text-muted">{formatDate(d.date, 'weekday')}</div>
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
