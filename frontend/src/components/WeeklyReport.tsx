import { useMemo } from 'react'
import { lastMonth, lastWeekStart, rangeReport, weekEndTarget, weeklyReport, type WeeklyReport } from '../lib/coaching'
import { daysBetween, todayISO } from '../lib/dates'
import { eu, fmt0, fmtE, formatDate, signed, toW, wu } from '../lib/format'
import { useSeries, useTargets } from '../store/selectors'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'
import { locale, t } from '../i18n'

const kgText = (v: number) => signed(toW(v)!, (n) => n.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }), '±')

/** The six numbers both reports show, in the same order. */
function reportStats(report: WeeklyReport): [string, string, string?][] {
  return [
    [t('Days logged'), t('{n} of {days}', { n: report.loggedDays, days: daysBetween(report.start, report.end) + 1 })],
    [
      t('Avg. intake'),
      report.avgKcal != null ? `${fmtE(report.avgKcal)} ${eu()}` : '–',
      report.targetKcal != null ? t('target {n}', { n: fmtE(report.targetKcal) }) : undefined,
    ],
    [t('Avg. protein'), report.avgProtein != null ? `${fmt0(report.avgProtein)} g` : '–'],
    [t('Weigh-ins'), String(report.weighIns)],
    [t('Trend weight'), report.trendChange != null ? `${kgText(report.trendChange)} ${wu()}` : '–'],
    [t('Avg. steps'), report.avgSteps != null ? fmt0(report.avgSteps) : '–'],
  ]
}

function ReportGrid({ stats }: { stats: [string, string, string?][] }) {
  return (
    <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 tabular-nums">
      {stats.map(([label, value, sub]) => (
        <div key={label}>
          <dt className="text-label text-muted">{label}</dt>
          <dd className="text-body font-semibold">{value}</dd>
          {sub && <dd className="text-micro text-muted">{sub}</dd>}
        </div>
      ))}
    </dl>
  )
}

/**
 * The same six numbers over the last complete calendar month – a card of the Overview, so it can be moved or
 * hidden like the others. Shown from the first logged day of that month; before that there is nothing to report.
 */
export function MonthReportCard({ className = '' }: { className?: string }) {
  const s = useSeries()
  const targets = useTargets()
  const checkIns = useStore((st) => st.checkIns)
  const today = todayISO()
  const month = lastMonth(today)
  const report = useMemo(() => {
    const end = rangeReport(s.grid, s.trendWeight, month.start, month.end)?.end
    return rangeReport(s.grid, s.trendWeight, month.start, month.end, weekEndTarget(checkIns, end, targets?.kcal ?? null))
  }, [s, month.start, month.end, checkIns, targets])

  if (!report || report.loggedDays + report.weighIns === 0) return null
  return (
    <section className={`rounded-card bg-surface p-4 ${className}`} aria-label={t('Last month')}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-section font-semibold">{t('Last month')}</h2>
        <span className="text-label text-muted">{formatDate(report.start, 'month')}</span>
      </div>
      <ReportGrid stats={reportStats(report)} />
    </section>
  )
}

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
  const stats = reportStats(report)
  return (
    <section className={`rounded-card bg-surface p-4 ${className}`} aria-label={t('Weekly report')}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-section font-semibold">{t('Last week')}</h2>
        <span className="text-label text-muted">
          {formatDate(report.start, 'short')} – {formatDate(report.end, 'short')}
        </span>
      </div>
      <ReportGrid stats={stats} />
      <button
        className="btn mt-4 w-full"
        onClick={() => undoable(t('Weekly report hidden'), () => useStore.getState().updateSettings({ weeklyReportSeen: week }))}
      >
        {t('Done')}
      </button>
    </section>
  )
}
