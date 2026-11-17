import { locale, t, type TKey } from '../../i18n'
import type { ReactNode } from 'react'
import type { GoalType } from '../../lib/checkIn'
import { formatDate, roundE } from '../../lib/format'
import type { MacroTargets } from '../../lib/coachedProgram'

// Monday-based week letters in the app language (2026-11-02 is a Monday).
export const weekdays = () => Array.from({ length: 7 }, (_, i) => formatDate(`2026-11-0${2 + i}`, 'dayLetter'))
export const TYPE_LABEL: Record<GoalType, TKey> = { cut: 'Lose', maintain: 'Maintain', bulk: 'Gain' }
export const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString(locale(), { maximumFractionDigits: 2 })} %`

export function ProgramBars({ days }: { days: MacroTargets[] }) {
  const total = Math.max(1, ...days.map((d) => 4 * d.proteinG + 9 * d.fatG + 4 * d.carbsG))
  const h = (k: number) => `${Math.max(16, (k / total) * 190)}px`
  return (
    <div className="grid grid-cols-7 gap-1.5" data-testid="program-bars">
      {weekdays().map((d, i) => {
        const { kcal, proteinG: p, fatG: f, carbsG: c } = days[i]
        return (
          <div key={i} className="flex flex-col items-stretch justify-end gap-1 text-center text-micro font-semibold text-ink">
            <span className="text-label font-semibold tabular-nums text-text" data-testid="program-bar-kcal">
              {roundE(kcal)}
            </span>
            <span className="grid place-items-center rounded-control bg-protein text-on-protein" style={{ height: h(4 * p) }}>
              {p} {t('P')}
            </span>
            <span className="grid place-items-center rounded-control bg-fat text-on-fat" style={{ height: h(9 * f) }}>
              {f} {t('F')}
            </span>
            <span className="grid place-items-center rounded-control bg-carbs text-on-carbs" style={{ height: h(4 * c) }}>
              {c} {t('C')}
            </span>
            <span className="mt-1 text-body font-medium text-text">{d}</span>
          </div>
        )
      })}
    </div>
  )
}

export function Slider({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  hint,
}: {
  label: string
  value: number
  display: ReactNode
  min: number
  max: number
  step: number
  onChange(v: number): void
  hint?: string
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between text-body">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{display}</span>
      </div>
      <input
        type="range"
        className="w-full accent-[var(--color-accent)]"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <p className="text-label text-muted">{hint}</p>}
    </label>
  )
}
