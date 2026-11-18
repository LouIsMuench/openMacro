import { DEFAULT_EXPENDITURE_PARAMS, type ExpenditureParams } from '../../lib/expenditure'
import { fmtE, parseNum } from '../../lib/format'
import { undoable } from '../../store/undo'
import { useSeries } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { t, type TKey } from '../../i18n'
import { DraftNumInput } from '../../components/Numpad'
import { Notice } from '../../components/ui/Notice'
import { useFieldNote } from '../../components/useFieldNote'
import { Section } from './shared'

const PARAMS: { key: keyof ExpenditureParams; label: TKey; hint: TKey; step: number; min: number; max: number }[] = [
  { key: 'rho', label: 'Tissue energy density (ρ)', hint: 'Tissue energy density, damped (up to 7500)', step: 50, min: 3000, max: 7500 },
  { key: 'windowK', label: 'Window in days', hint: 'Rolling window', step: 1, min: 7, max: 28 },
  { key: 'minLoggedDays', label: 'Minimum logged days', hint: 'in window, else holding', step: 1, min: 1, max: 28 },
  { key: 'minNutritionDaysPerWindow', label: 'Nutrition days per 7 days', hint: 'Holding rule (0 = off)', step: 1, min: 0, max: 7 },
  { key: 'minWeighInsPerWindow', label: 'Weigh-ins per 7 days', hint: 'Holding rule (0 = off)', step: 1, min: 0, max: 7 },
  { key: 'betaInit', label: 'Learning rate at the start (β)', hint: 'Learning rate, first 35 logged days', step: 0.001, min: 0, max: 1 },
  { key: 'betaSteady', label: 'Learning rate later (β)', hint: 'Learning rate afterwards', step: 0.001, min: 0, max: 1 },
  { key: 'maxDailyStep', label: 'Largest change per day', hint: 'Rate limiter', step: 0.1, min: 0, max: 100 },
  { key: 'stepGamma', label: 'Energy per step (γ)', hint: 'Step-informed feedforward', step: 0.001, min: 0, max: 0.1 },
  { key: 'baselineSteps', label: 'Baseline steps', hint: 'Reference for γ', step: 100, min: 1000, max: 30000 },
]

/** One parameter: plain name first, the default as example, "Saved" or the allowed range at the field ([M-06]). */
function ParamField({ p, value, onSave }: { p: (typeof PARAMS)[number]; value: number | undefined; onSave(v: number | null): void }) {
  const note = useFieldNote()
  return (
    <label className="block">
      <span className="block text-label">{t(p.label)}</span>
      <DraftNumInput
        className={`field tabular-nums ${value != null ? 'border-focus' : ''}`}
        placeholder={String(DEFAULT_EXPENDITURE_PARAMS[p.key])}
        initial={String(value ?? '')}
        label={t(p.label)}
        onCommit={(raw) => {
          if (!raw.trim()) {
            if (value != null) {
              onSave(null)
              note.saved()
            }
            return
          }
          const v = parseNum(raw)
          if (v == null || v < p.min || v > p.max) return note.invalid(t('Between {min} and {max}', { min: String(p.min), max: String(p.max) }))
          if (v === value) return
          onSave(v)
          note.saved()
        }}
        aria-describedby={`hint-${p.key}`}
      />
      <span id={`hint-${p.key}`} className="text-micro text-muted">
        {t(p.hint)}
      </span>
      {note.view}
    </label>
  )
}

export function Algorithm() {
  const algorithm = useStore((s) => s.settings.algorithm)
  const updateSettings = useStore((s) => s.updateSettings)
  const series = useSeries()
  const save = (p: (typeof PARAMS)[number], v: number | null) => {
    const next = { ...useStore.getState().settings.algorithm }
    if (v == null || v === DEFAULT_EXPENDITURE_PARAMS[p.key]) delete next[p.key]
    else next[p.key] = v
    undoable(t('{name} saved', { name: t(p.label) }), () => updateSettings({ algorithm: next }))
  }
  return (
    <Section
      title={t('Algorithm')}
      subtitle={t('Expenditure V3. Current expenditure: {n} {unit}. Empty fields = default value.', { n: fmtE(series.baseTdee.at(-1)) })}
    >
      <Notice className="mb-3">{t('These values steer how your expenditure is estimated. The defaults are tested; change them only if you know why.')}</Notice>
      <div className="grid grid-cols-2 gap-3">
        {PARAMS.map((p) => (
          <ParamField key={p.key} p={p} value={algorithm[p.key]} onSave={(v) => save(p, v)} />
        ))}
      </div>
      <button
        className="btn mt-3 w-full"
        disabled={Object.keys(algorithm).length === 0}
        onClick={() => undoable(t('Defaults restored'), () => updateSettings({ algorithm: {} }))}
      >
        {t('Reset to defaults')}
      </button>
    </Section>
  )
}
