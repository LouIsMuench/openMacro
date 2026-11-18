import { locale, t, type TKey } from '../../i18n'
import type { ReactNode } from 'react'
import type { Settings } from '../../lib/appState'
import type { GoalType } from '../../lib/checkIn'
import { addDays } from '../../lib/dates'
import { eu, fmtE, formatDate, roundE, signed } from '../../lib/format'
import type { MacroTargets } from '../../lib/coachedProgram'
import { macroKcal } from '../../lib/metrics'
import { type ProgramSettings, targetsForDate } from '../../lib/program'

/**
 * Program preferences on their way to the check-in ([P-06]): the check-in previews with them and writes them only with
 * "Apply" or "Keep current targets". Dismissing the check-in drops them, so nothing is stored before a confirmation.
 */
let programDraft: Partial<Settings> | null = null
export const pendingProgram = () => programDraft
export const setPendingProgram = (draft: Partial<Settings> | null) => {
  programDraft = draft
}

// One Monday-based week (2026-11-02 is a Monday): stands for the weekdays Mon … Sun.
const WEEK = Array.from({ length: 7 }, (_, i) => addDays('2026-11-02', i))
/** Weekday names Mon … Sun in the app language (letters by default). */
export const weekdays = (style: 'dayLetter' | 'dayName' = 'dayLetter') => WEEK.map((d) => formatDate(d, style))
/** Daily targets Mon … Sun under a program (seven equal days without one). */
export const programWeek = (base: MacroTargets, program: ProgramSettings | undefined) => WEEK.map((d) => targetsForDate(base, program, d))
export const TYPE_LABEL: Record<GoalType, TKey> = { cut: 'Lose', maintain: 'Maintain', bulk: 'Gain' }
export const pct = (v: number) => `${signed(v, (n) => n.toLocaleString(locale(), { maximumFractionDigits: 2 }))} %`

export function ProgramBars({ days }: { days: MacroTargets[] }) {
  const energy = days.map((d) => macroKcal({ calories: null, protein: d.proteinG, fat: d.fatG, carbs: d.carbsG }))
  const total = Math.max(1, ...energy.map((k) => k.protein + k.fat + k.carbs))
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
            <span className="grid place-items-center rounded-control bg-protein text-on-protein" style={{ height: h(energy[i].protein) }}>
              {p} {t('P')}
            </span>
            <span className="grid place-items-center rounded-control bg-fat text-on-fat" style={{ height: h(energy[i].fat) }}>
              {f} {t('F')}
            </span>
            <span className="grid place-items-center rounded-control bg-carbs text-on-carbs" style={{ height: h(energy[i].carbs) }}>
              {c} {t('C')}
            </span>
            <span className="mt-1 text-body font-medium text-text">{d}</span>
          </div>
        )
      })}
    </div>
  )
}

/** The four daily targets in one row (energy, protein, fat, carbs); `colored` gives the macros their data colour. */
export function TargetsGrid({ targets, colored = false }: { targets: Pick<MacroTargets, 'kcal' | 'proteinG' | 'fatG' | 'carbsG'>; colored?: boolean }) {
  return (
    <dl className="grid grid-cols-4 gap-2 tabular-nums">
      {(
        [
          [fmtE(targets.kcal), eu(), ''],
          [targets.proteinG, t('Protein'), 'text-protein'],
          [targets.fatG, t('Fat'), 'text-fat'],
          [targets.carbsG, t('Carbs'), 'text-carbs'],
        ] as const
      ).map(([v, l, color]) => (
        <div key={l}>
          <dd className={colored && color ? `text-value ${color}` : 'text-value'}>{v}</dd>
          <dt className="text-label text-muted">{l}</dt>
        </div>
      ))}
    </dl>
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
  ariaLabel,
}: {
  label: string
  value: number
  display: ReactNode
  min: number
  max: number
  step: number
  onChange(v: number): void
  hint?: string
  /** Accessible name of the range input (otherwise the label text, including the shown value). */
  ariaLabel?: string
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
        aria-label={ariaLabel}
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
