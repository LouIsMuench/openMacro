import { locale } from '../i18n'
import { useMemo } from 'react'
import { lastWeekStart, weeklyReport } from '../lib/coaching'
import { todayISO } from '../lib/dates'
import { fmt0, formatDate } from '../lib/format'
import { useSeries, useTargets } from '../store/selectors'
import { useStore } from '../store/useStore'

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
    const past = end ? [...checkIns].reverse().find((c) => c.date <= end)?.after.kcal : undefined
    return weeklyReport(s.grid, s.trendWeight, week, past ?? targets?.kcal ?? null)
  }, [s, week, checkIns, targets])

  if (!report || seen === week || report.loggedDays + report.weighIns === 0) return null
  const kg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const stats: [string, string, string?][] = [
    ['Days logged', `${report.loggedDays} of 7`],
    ['Avg. intake', report.avgKcal != null ? `${fmt0(report.avgKcal)} kcal` : '–', report.targetKcal != null ? `target ${fmt0(report.targetKcal)}` : undefined],
    ['Avg. protein', report.avgProtein != null ? `${fmt0(report.avgProtein)} g` : '–'],
    ['Weigh-ins', String(report.weighIns)],
    ['Trend weight', report.trendChange != null ? `${kg(report.trendChange)} kg` : '–'],
    ['Avg. steps', report.avgSteps != null ? fmt0(report.avgSteps) : '–'],
  ]
  return (
    <section className={`rounded-2xl bg-surface p-4 ${className}`} aria-label="Weekly report">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Last week</h2>
        <span className="text-sm text-muted">{formatDate(report.start, 'short')} – {formatDate(report.end, 'short')}</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 tabular-nums">
        {stats.map(([label, value, sub]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-[17px] font-semibold">{value}</dd>
            {sub && <dd className="text-[11px] text-muted">{sub}</dd>}
          </div>
        ))}
      </dl>
      <button className="btn mt-4 w-full" onClick={() => useStore.getState().updateSettings({ weeklyReportSeen: week })}>Done</button>
    </section>
  )
}
