import { IconReset } from '../icons'
import { NumInput } from '../Numpad'
import { useState } from 'react'
import { caloriesFromInput, kcalFromMacros } from '../../lib/foodLog'
import { eu, parseNum, roundE } from '../../lib/format'
import { t } from '../../i18n'
import type { QuickValues } from '../../store/useUI'

/**
 * Direct macro entry. Calories follow 4P + 4C + 9F live until the user types their own value. `primary: false` when
 * another button on the screen (the plate footer) is the primary one.
 */
export function QuickAdd({
  onSubmit,
  submitLabel,
  initial,
  primary = true,
}: {
  onSubmit(v: QuickValues): void
  submitLabel: string
  initial?: QuickValues
  primary?: boolean
}) {
  const str = (v: number | undefined) => (v ? String(v) : '')
  const [name, setName] = useState(initial?.name ?? '')
  const [p, setP] = useState(str(initial?.protein))
  const [c, setC] = useState(str(initial?.carbs))
  const [f, setF] = useState(str(initial?.fat))
  const [kcalOverride, setKcalOverride] = useState<string | null>(() =>
    initial && Math.round(initial.calories) !== Math.round(kcalFromMacros(initial.protein, initial.carbs, initial.fat))
      ? String(roundE(initial.calories))
      : null,
  )

  const protein = parseNum(p) ?? 0
  const carbs = parseNum(c) ?? 0
  const fat = parseNum(f) ?? 0
  const computed = kcalFromMacros(protein, carbs, fat)
  // The calorie field is shown and typed in the chosen unit (kcal / kJ); stored in kcal.
  // An emptied field counts as 0, not as "nothing typed".
  const calories = caloriesFromInput(kcalOverride != null ? (parseNum(kcalOverride) ?? 0) : null, protein, carbs, fat, { round: false })
  const valid = calories > 0 || protein + carbs + fat > 0

  const macro = (label: string, value: string, set: (v: string) => void, color: string) => (
    <label className="block min-w-0">
      <span className={`mb-1 block truncate text-label ${color}`}>{label} (g)</span>
      <NumInput className="field text-right tabular-nums" placeholder="0" value={value} onChange={set} label={`${label} (g)`} unit="g" ops={false} />
    </label>
  )

  return (
    <form
      className="space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ name, calories, protein, carbs, fat })
      }}
    >
      {/* Calories first and big: the most common quick entry is just a number ([Q-01]). */}
      <div>
        <div className="mb-1 flex min-h-11 items-center justify-between gap-2 text-label text-muted">
          <span>{t('Calories ({unit})')}</span>
          {kcalOverride != null ? (
            <button type="button" className="btn-text -mr-3" onClick={() => setKcalOverride(null)}>
              <IconReset width={16} height={16} aria-hidden />
              {t('from macros ({n})', { n: roundE(computed) })}
            </button>
          ) : (
            <span>{t('= 4·P + 4·C + 9·F')}</span>
          )}
        </div>
        <NumInput
          className={`field !h-14 text-right !text-value tabular-nums ${kcalOverride != null ? 'border-focus' : ''}`}
          integer
          value={kcalOverride ?? String(roundE(computed))}
          onChange={setKcalOverride}
          aria-label={t('Calories')}
          unit={eu()}
          ops={false}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {macro(t('Protein'), p, setP, 'text-protein')}
        {macro(t('Fat'), f, setF, 'text-fat')}
        {macro(t('Carbs'), c, setC, 'text-carbs')}
      </div>
      <label className="block">
        <span className="mb-1 block text-label text-muted">{t('Name (optional)')}</span>
        <input className="field" placeholder={t('e.g. Restaurant lunch')} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button className={`btn ${primary ? 'btn-primary' : ''} w-full`} type="submit" disabled={!valid}>
        {submitLabel}
      </button>
    </form>
  )
}
