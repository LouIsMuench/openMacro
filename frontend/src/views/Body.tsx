import { useMemo } from 'react'
import { DetailChart } from '../components/charts'
import { IconChevron, IconPlus } from '../components/icons'
import { fmt1, formatDate, kg1 } from '../lib/format'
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

  return (
    <Screen title={t('Body Metrics')}>
      {last ? (
        <>
          <div className="grid grid-cols-3 gap-2 px-5 pb-3">
            <div>
              <div className="text-[13px] text-muted">{t('Body fat')}</div>
              <div className="text-[28px] font-semibold tabular-nums">
                {kg1(last.pct)}
                <span className="text-sm font-normal"> %</span>
              </div>
            </div>
            <div>
              <div className="text-[13px] text-muted">{t('Fat mass')}</div>
              <div className="text-[28px] font-semibold tabular-nums">
                {last.fatMass != null ? kg1(last.fatMass) : '–'}
                <span className="text-sm font-normal"> kg</span>
              </div>
            </div>
            <div>
              <div className="text-[13px] text-muted">{t('Lean mass')}</div>
              <div className="text-[28px] font-semibold tabular-nums">
                {last.leanMass != null ? kg1(last.leanMass) : '–'}
                <span className="text-sm font-normal"> kg</span>
              </div>
            </div>
          </div>
          <p className="px-5 pb-2 text-sm text-muted">
            {t('Last measurement {date}', { date: formatDate(last.date, 'weekdayYear') })}
            {first && first !== last
              ? ` · ${t('since {date} {change} percentage points', { date: formatDate(first.date, 'weekdayYear'), change: `${last.pct - first.pct >= 0 ? '+' : '−'}${kg1(Math.abs(last.pct - first.pct))}` })}`
              : ''}
          </p>
          <DetailChart
            dates={rows.map((r) => r.date)}
            format={(v) => fmt1(v)}
            minSpan={2}
            granularity="M"
            main={{ values: rows.map((r) => r.pct), color: 'var(--color-fat)', marker: () => 'hollow', width: 2 }}
          />
          <p className="mx-5 mt-1 text-xs text-muted">
            {t('Each point is one measurement (spacing is not to time scale). Scale readings fluctuate a lot – watch the trend.')}
          </p>
        </>
      ) : (
        <p className="mx-5 py-8 text-center text-sm text-muted">{t('No body-fat measurements yet. Enter the value when you weigh in.')}</p>
      )}

      <div className="mx-4 mb-3 mt-6 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{t('Measurements')}</h2>
        <button className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3.5 py-2 text-sm" onClick={() => set({ editWeighIn: 'new' })}>
          <IconPlus width={16} height={16} />
          {t('Measurement')}
        </button>
      </div>
      <div className="mx-4 divide-y divide-line rounded-2xl bg-surface">
        {[...rows].reverse().map((r) => (
          <button key={r.date} onClick={() => set({ editWeighIn: r.date })} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2">
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-medium tabular-nums">
                {kg1(r.pct)} %{r.weight != null ? <span className="text-sm font-normal text-muted"> · {kg1(r.weight)} kg</span> : ''}
              </div>
              <div className="text-sm text-muted">{formatDate(r.date, 'weekdayYear')}</div>
            </div>
            {r.leanMass != null && <span className="text-sm text-muted tabular-nums">{t('{n} kg lean', { n: kg1(r.leanMass) })}</span>}
            <IconChevron width={16} height={16} className="text-muted" />
          </button>
        ))}
      </div>
    </Screen>
  )
}
