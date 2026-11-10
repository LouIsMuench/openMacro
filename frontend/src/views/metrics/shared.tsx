import type { ReactNode } from 'react'
import { t, type TKey } from '../../i18n'
import { formatDate } from '../../lib/format'
import type { ISODate } from '../../lib/types'

export const MACROS = {
  calories: { label: 'Calories', color: 'var(--color-kcal)', target: 'kcal' },
  protein: { label: 'Protein', color: 'var(--color-protein)', target: 'proteinG' },
  fat: { label: 'Fat', color: 'var(--color-fat)', target: 'fatG' },
  carbs: { label: 'Carbs', color: 'var(--color-carbs)', target: 'carbsG' },
} as const satisfies Record<string, { label: TKey; color: string; target: string }>
export type MacroKey = keyof typeof MACROS

export const avgOf = (v: (number | null)[]) => {
  const x = v.filter((n): n is number => n != null)
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null
}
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
