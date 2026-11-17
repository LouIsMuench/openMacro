import { useState } from 'react'
import { t } from '../../i18n'
import { DetailChart } from '../../components/charts'
import { IconPencil, IconPlus } from '../../components/icons'
import { MonthList } from '../../components/MonthList'
import { aggregateMean, interpolateGaps } from '../../lib/analytics'
import { fmt1, formatDate, kg1, signed, fmtW, toW, wu, readingsText } from '../../lib/format'
import { rangeSummary } from '../../lib/insights'
import { useSeries } from '../../store/selectors'
import { useUI } from '../../store/useUI'
import { AxisButton, bucketLabel, ChartControls, DataSources, Header, Screen, useBuckets, useChartControls } from '../Details'
import { Legend, range, SourceBadge } from './shared'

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
  // In the chosen unit (kg or lb).
  const scale = aggregateMean(
    slice.map((d) => toW(d.scaleWeight)),
    b,
  )
  const sum = rangeSummary(interpolateGaps(slice.map((d) => toW(d.scaleWeight))))
  const rows = s.grid.filter((d) => d.scaleWeight != null).reverse()
  return (
    <Screen
      title={t('Scale Weight')}
      action={
        <button className="rounded-full p-2" onClick={() => openWeight()} aria-label={t('Add weigh-in')}>
          <IconPlus width={24} height={24} />
        </button>
      }
    >
      {hover != null && b.dates[hover] ? (
        <Header
          label={[t('Scale weight'), '']}
          value={scale[hover] != null ? kg1(scale[hover]) : '–'}
          unit={wu()}
          diff=""
          sub={bucketLabel(b.dates[hover], c.granularity)}
          right={<AxisButton c={c} />}
        />
      ) : (
        <Header
          label={[t('Average'), t('Difference')]}
          value={sum ? kg1(sum.average) : '–'}
          unit={wu()}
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
        main={{ values: interpolateGaps(scale), color: 'var(--color-muted)', marker: (i) => (scale[i] != null ? 'hollow' : null), width: 2 }}
      />
      <ChartControls c={c} />
      <Legend items={[[<span key="m" className="h-2.5 w-2.5 rounded-full border-2 border-muted" />, t('Scale weight')]]} />
      <div className="mt-8 space-y-4">
        <DataSources sources={['weights']} />
        <MonthList
          rows={rows}
          render={(d) => (
            <div key={d.date} className="flex items-center gap-3 px-4 py-3" data-testid="weigh-in-row">
              <div className="flex-1">
                <div className="text-body font-medium tabular-nums">
                  {fmtW(d.scaleWeight)} {wu()}
                  {d.fatPercent != null && <span className="ml-2 text-muted">{fmt1(d.fatPercent)} %</span>}
                </div>
                {d.weighIns && d.weighIns.length > 1 && (
                  <div className="text-label text-muted tabular-nums" data-testid="weigh-in-readings">
                    {readingsText(d.weighIns)}
                  </div>
                )}
                <div className="flex items-center gap-2 text-label text-muted">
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
