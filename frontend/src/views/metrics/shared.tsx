import { useMemo, useState, type ReactNode } from 'react'
import { t, type TKey } from '../../i18n'
import { Segmented } from '../../components/Segmented'
import { IconAxis, IconBack, IconBurger, IconChevron, IconScale } from '../../components/icons'
import { bucketDates, RANGES, rangeStart, type Buckets, type Granularity, type RangeKey } from '../../lib/analytics'
import { formatDate } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { useUI } from '../../store/useUI'

/** Scaffolding shared by the detail screens (Expenditure, Trend weight, metrics, nutrients, body, data managers). */

export const MACROS = {
  calories: { label: 'Calories', color: 'var(--color-kcal)', target: 'kcal' },
  protein: { label: 'Protein', color: 'var(--color-protein)', target: 'proteinG' },
  fat: { label: 'Fat', color: 'var(--color-fat)', target: 'fatG' },
  carbs: { label: 'Carbs', color: 'var(--color-carbs)', target: 'carbsG' },
} as const satisfies Record<string, { label: TKey; color: string; target: string }>
export type MacroKey = keyof typeof MACROS

export const range = (dates: ISODate[]) => (dates.length ? `${formatDate(dates[0], 'medium')} – ${formatDate(dates.at(-1)!, 'medium')}` : '')

export function Legend({ items }: { items: [ReactNode, string][] }) {
  return (
    <div className="mx-4 mt-6 flex flex-wrap justify-around gap-3 rounded-card bg-surface px-3 py-4 text-body">
      {items.map(([mark, label]) => (
        <span key={label} className="flex items-center gap-2">
          {mark}
          {label}
        </span>
      ))}
    </div>
  )
}
export const swatch = (color: string, opacity = 1) => <span className="h-2.5 w-2.5 rounded-full" style={{ background: color, opacity }} aria-hidden />
export const SourceBadge = ({ health }: { health: boolean }) => (
  <span className={`rounded-control px-1.5 py-0.5 text-micro font-semibold ${health ? 'bg-kcal/20 text-kcal' : 'bg-surface-2 text-muted'}`}>
    {health ? t('Health Connect') : t('Manual / import')}
  </span>
)

export function Screen({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const closeDetail = useUI((s) => s.closeDetail)
  return (
    <div className="min-h-dvh pb-dock-12">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-2 py-3">
          <button className="grid h-11 w-11 place-items-center rounded-full" onClick={closeDetail} aria-label={t('Back')}>
            <IconBack width={24} height={24} />
          </button>
          <h1 className="min-w-0 flex-1 truncate pl-1 text-section font-semibold">{title}</h1>
          {action}
        </div>
      </header>
      <main className="mx-auto max-w-xl">{children}</main>
    </div>
  )
}

export function Header({
  label,
  value,
  unit,
  diff,
  sub,
  right,
}: {
  label: [string, string]
  value: string
  unit: string
  diff: string
  sub: string
  right?: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pb-2">
      <div className="min-w-0">
        <div className="text-label text-muted">{label[0]}</div>
        <div className="mt-0.5 text-display font-bold tabular-nums">
          {value}
          <span className="ml-1 text-body font-normal text-muted">{unit}</span>
        </div>
        {/* The second figure (difference or status) and the period on one line. */}
        <div className="mt-1.5 text-label text-muted tabular-nums">
          {label[1]}{' '}
          <span className="font-semibold text-text">
            {diff}
            {diff && diff !== '–' && unit ? ` ${unit}` : ''}
          </span>
          {sub && ` · ${sub}`}
        </div>
      </div>
      {right}
    </div>
  )
}

const GRANULARITY: { key: Granularity; short: string; label: TKey }[] = [
  { key: 'D', short: 'D', label: 'Day' },
  { key: 'W', short: 'W', label: 'Week' },
  { key: 'M', short: 'M', label: 'Month' },
]

/** Range chips + day/week/month menu (native select: works well on touch devices). */
export function ChartControls({ c }: { c: ReturnType<typeof useChartControls> }) {
  return (
    <div className="mx-4 mt-3 flex gap-2">
      <Segmented label={t('Range')} stretch className="flex-1" value={c.range} onChange={c.setRange} options={RANGES.map((r) => [r.key, r.key] as const)} />
      <label className="relative flex items-center gap-1 rounded-control bg-surface-2 px-4 text-body font-medium">
        {GRANULARITY.find((g) => g.key === c.granularity)!.short}
        <IconChevron width={16} height={16} className="rotate-90" />
        <select
          className="absolute inset-0 cursor-pointer opacity-0"
          value={c.granularity}
          aria-label={t('Group by')}
          onChange={(e) => c.setGranularity(e.target.value as Granularity)}
        >
          {GRANULARITY.map((g) => (
            <option key={g.key} value={g.key}>
              {t(g.label)}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export function AxisButton({ c }: { c: ReturnType<typeof useChartControls> }) {
  return (
    <button
      onClick={() => c.setAxis(c.axis === 'fit' ? 'expanded' : 'fit')}
      aria-pressed={c.axis === 'expanded'}
      aria-label={c.axis === 'fit' ? t('Expand axis') : t('Fit axis')}
      className={`mt-2 grid h-12 w-12 place-items-center rounded-full ${c.axis === 'expanded' ? 'chip-selected' : 'bg-surface-2'}`}
    >
      <IconAxis />
    </button>
  )
}

/** Label of a chart point for the hover header. */
export function bucketLabel(date: ISODate, g: Granularity): string {
  if (g === 'M') return formatDate(date, 'month')
  if (g === 'W') return t('Week of {date}', { date: formatDate(date, 'medium') })
  return formatDate(date, 'medium')
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mx-4 rounded-card bg-surface p-4">
      {title && <h3 className="mb-2 text-section font-semibold">{title}</h3>}
      {children}
    </section>
  )
}

/** "Data Sources" card linking to the data managers. */
export function DataSources({ sources }: { sources: ('nutrition' | 'weights')[] }) {
  const openDetail = useUI((s) => s.openDetail)
  const rows = { nutrition: [IconBurger, t('Nutrition Data')], weights: [IconScale, t('Scale Weight')] } as const
  return (
    <div>
      <h3 className="mx-5 mb-2 text-section font-semibold">{t('Data Sources')}</h3>
      <section className="mx-4 divide-y divide-line rounded-card bg-surface">
        {sources.map((k) => {
          const [Icon, label] = rows[k]
          return (
            <button key={k} onClick={() => openDetail(k)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left active:bg-surface-2">
              <Icon width={20} height={20} />
              <span className="flex-1">
                <span className="block text-body font-medium">{label}</span>
                <span className="block text-label text-muted">{t('Manage data')}</span>
              </span>
              <IconChevron width={20} height={20} className="text-muted" />
            </button>
          )
        })}
      </section>
    </div>
  )
}

export function Tile({ value, unit, title, text }: { value: string; unit?: string; title: string; text: string }) {
  return (
    <div className="flex gap-4 py-3" data-testid="tile">
      <div className="grid h-[92px] w-[92px] shrink-0 place-items-center rounded-control bg-surface-2 text-center">
        <div>
          <div className="text-value font-semibold tabular-nums">{value}</div>
          {unit && <div className="text-label text-muted">{unit}</div>}
        </div>
      </div>
      <div>
        <div className="text-section font-semibold">{title}</div>
        <p className="text-label text-muted">{text}</p>
      </div>
    </div>
  )
}

export function useChartControls(length: number) {
  const [range, setRange] = useState<RangeKey>('1M')
  const [granularity, setGranularity] = useState<Granularity>('D')
  const [axis, setAxis] = useState<'fit' | 'expanded'>('fit')
  const start = rangeStart(length, range)
  return { range, setRange, start, granularity, setGranularity, axis, setAxis }
}

export const useBuckets = (dates: ISODate[], g: Granularity): Buckets => useMemo(() => bucketDates(dates, g), [dates, g])
