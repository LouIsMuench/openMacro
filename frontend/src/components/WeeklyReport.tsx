import { useMemo } from 'react'
import { lastWeekStart, weekEndTarget, weeklyReport } from '../lib/coaching'
import { todayISO } from '../lib/dates'
import { eu, fmt0, fmtE, formatDate, signed, toW, wu } from '../lib/format'
import { useSeries, useTargets } from '../store/selectors'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'
import { locale, t } from '../i18n'

/**
 * Weekly report (Phase 5.3): a neutral summary of the last complete week, shown on the dashboard until
 * dismissed. No judgement, no colors for "good" or "bad" – just the numbers.
 */
export function WeeklyReportCard({ className = '' }: { className?: string }) {
  const s = useSeries()
  const targets = useTargets()
  const checkIns = useStore((st) => st.checkIns)
  const seen = useStore((st) => st.settings.weeklyReportSeen)
  const today = todayISO()
  const week = lastWeekStart(today)
  const report = useMemo(() => {
    // Target that was active at the end of that week (check-in history), else the current one.
    const end = weeklyReport(s.grid, s.trendWeight, week)?.end
    return weeklyReport(s.grid, s.trendWeight, week, weekEndTarget(checkIns, end, targets?.kcal ?? null))
  }, [s, week, checkIns, targets])

  if (!report || seen === week || report.loggedDays + report.weighIns === 0) return null
  const kg = (v: number) => signed(toW(v)!, (n) => n.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }), '±')
  const stats: [string, string, string?][] = [
    [t('Days logged'), t('{n} of 7', { n: report.loggedDays })],
    [
      t('Avg. intake'),
      report.avgKcal != null ? `${fmtE(report.avgKcal)} ${eu()}` : '–',
      report.targetKcal != null ? t('target {n}', { n: fmtE(report.targetKcal) }) : undefined,
    ],
    [t('Avg. protein'), report.avgProtein != null ? `${fmt0(report.avgProtein)} g` : '–'],
    [t('Weigh-ins'), String(report.weighIns)],
    [t('Trend weight'), report.trendChange != null ? `${kg(report.trendChange)} ${wu()}` : '–'],
    [t('Avg. steps'), report.avgSteps != null ? fmt0(report.avgSteps) : '–'],
  ]
  return (
    <section className={`rounded-card bg-surface p-4 ${className}`} aria-label={t('Weekly report')}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-section font-semibold">{t('Last week')}</h2>
        <span className="text-label text-muted">
          {formatDate(report.start, 'short')} – {formatDate(report.end, 'short')}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 tabular-nums">
        {stats.map(([label, value, sub]) => (
          <div key={label}>
            <dt className="text-label text-muted">{label}</dt>
            <dd className="text-body font-semibold">{value}</dd>
            {sub && <dd className="text-micro text-muted">{sub}</dd>}
          </div>
        ))}
      </dl>
      <button
        className="btn mt-4 w-full"
        onClick={() => undoable(t('Weekly report hidden'), () => useStore.getState().updateSettings({ weeklyReportSeen: week }))}
      >
        {t('Done')}
      </button>
    </section>
  )
}
