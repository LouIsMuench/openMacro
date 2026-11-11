import { useMemo, useState } from 'react'
import { interpolateGaps } from '../lib/analytics'
import { dateRange } from '../lib/dates'
import { DetailChart } from '../components/charts'
import { IconChevron, IconPlus } from '../components/icons'
import { fmt1, formatDate, kg1, fmtW, wu } from '../lib/format'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Screen } from './Details'
import { t } from '../i18n'

/** Body composition: body-fat measurements (entered with a weigh-in) and derived fat / lean mass. */
export function BodyPage() {
  const days = useStore((s) => s.days)
  const set = useUI((s) => s.set)
  const rows = useMemo(
    () =>
      Object.values(days)
        .filter((d) => d.fatPercent != null)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((d) => ({
          date: d.date,
          pct: d.fatPercent!,
          weight: d.scaleWeight,
          fatMass: d.scaleWeight != null ? (d.scaleWeight * d.fatPercent!) / 100 : null,
          leanMass: d.scaleWeight != null ? d.scaleWeight * (1 - d.fatPercent! / 100) : null,
        })),
    [days],
  )
  const last = rows.at(-1)
  const first = rows[0]
  // A real time axis: one point per day between the first and the last measurement, the line drawn through the
  // measurements (markers only where one was taken).
  const grid = useMemo(() => (first && last ? dateRange(first.date, last.date) : []), [first, last])
  const raw = useMemo(() => {
    const byDate = new Map(rows.map((r) => [r.date, r.pct]))
    return grid.map((d) => byDate.get(d) ?? null)
  }, [grid, rows])
  const line = useMemo(() => interpolateGaps(raw), [raw])
  const [hover, setHover] = useState<number | null>(null)
  // The header shows the selected measurement (the latest one at or before the touched day), otherwise the latest.
  const shown = useMemo(() => {
    if (hover == null || !grid[hover]) return last
    const day = grid[hover]
    let pick = first
    for (const r of rows) if (r.date <= day) pick = r
    return pick
  }, [hover, grid, rows, first, last])

  return (
    <Screen title={t('Body')}>
      {last && shown ? (
        <>
          <div className="grid grid-cols-3 gap-2 px-5 pb-3">
            <div>
              <div className="text-label text-muted">{t('Body fat')}</div>
              <div className="text-title font-semibold tabular-nums">
                {kg1(shown.pct)}
                <span className="text-body font-normal"> %</span>
              </div>
            </div>
            <div>
              <div className="text-label text-muted">{t('Fat mass')}</div>
              <div className="text-title font-semibold tabular-nums">
                {shown.fatMass != null ? fmtW(shown.fatMass) : '–'}
                <span className="text-body font-normal"> {wu()}</span>
              </div>
            </div>
            <div>
              <div className="text-label text-muted">{t('Lean mass')}</div>
              <div className="text-title font-semibold tabular-nums">
                {shown.leanMass != null ? fmtW(shown.leanMass) : '–'}
                <span className="text-body font-normal"> {wu()}</span>
              </div>
            </div>
          </div>
          <p className="px-5 pb-2 text-label text-muted">
            {hover != null && shown !== last ? (
              <>
                {formatDate(shown.date, 'weekdayYear')}
                {shown.weight != null ? ` · ${fmtW(shown.weight)} ${wu()}` : ''}
              </>
            ) : (
              t('Last measurement {date}', { date: formatDate(last.date, 'weekdayYear') })
            )}
            {hover == null && first && first !== last
              ? ` · ${t('since {date} {change} percentage points', { date: formatDate(first.date, 'weekdayYear'), change: `${last.pct - first.pct >= 0 ? '+' : '−'}${kg1(Math.abs(last.pct - first.pct))}` })}`
              : ''}
          </p>
          <DetailChart
            dates={grid}
            format={(v) => fmt1(v)}
            minSpan={2}
            granularity={grid.length > 120 ? 'M' : 'D'}
            onHover={setHover}
            main={{ values: line, color: 'var(--color-muted)', marker: (i) => (raw[i] != null ? 'hollow' : null), width: 2 }}
          />
          <p className="mx-5 mt-1 text-label text-muted">{t('Scale readings fluctuate a lot – watch the trend.')}</p>
        </>
      ) : (
        <p className="mx-5 py-8 text-center text-label text-muted">{t('No body-fat measurements yet. Enter the value when you weigh in.')}</p>
      )}

      <div className="mx-4 mb-3 mt-6 flex items-center justify-between">
        <h2 className="text-section font-semibold">{t('Measurements')}</h2>
        <button className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3.5 py-2 text-body" onClick={() => set({ editWeighIn: 'new' })}>
          <IconPlus width={16} height={16} />
          {t('Measurement')}
        </button>
      </div>
      <div className="mx-4 divide-y divide-line rounded-card bg-surface">
        {[...rows].reverse().map((r) => (
          <button key={r.date} onClick={() => set({ editWeighIn: r.date })} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2">
            <div className="min-w-0 flex-1">
              <div className="text-body font-medium tabular-nums">
                {kg1(r.pct)} %
                {r.weight != null ? (
                  <span className="text-label font-normal text-muted">
                    {' '}
                    · {fmtW(r.weight)} {wu()}
                  </span>
                ) : (
                  ''
                )}
              </div>
              <div className="text-label text-muted">{formatDate(r.date, 'weekdayYear')}</div>
            </div>
            {r.leanMass != null && <span className="text-label text-muted tabular-nums">{t('{n} {wu} lean', { n: fmtW(r.leanMass) })}</span>}
            <IconChevron width={16} height={16} className="text-muted" />
          </button>
        ))}
      </div>
    </Screen>
  )
}
