import { IconReset } from '../icons'
import { NumInput } from '../Numpad'
import { useState } from 'react'
import { kcalFromMacros } from '../../lib/foodLog'
import { eu, fromEnergy, parseNum, roundE } from '../../lib/format'
import { t } from '../../i18n'

export interface QuickAddValues {
  name: string
  calories: number
  protein: number
  carbs: number
  fat: number
}

/** Direct macro entry. Calories follow 4P + 4C + 9F live until the user types their own value. */
export function QuickAdd({ onSubmit }: { onSubmit(v: QuickAddValues): void }) {
  const [name, setName] = useState('')
  const [p, setP] = useState('')
  const [c, setC] = useState('')
  const [f, setF] = useState('')
  const [kcalOverride, setKcalOverride] = useState<string | null>(null)

  const protein = parseNum(p) ?? 0
  const carbs = parseNum(c) ?? 0
  const fat = parseNum(f) ?? 0
  const computed = kcalFromMacros(protein, carbs, fat)
  // The calorie field is shown and typed in the chosen unit (kcal / kJ); stored in kcal.
  const calories = kcalOverride != null ? fromEnergy(parseNum(kcalOverride) ?? 0) : computed
  const valid = calories > 0 || protein + carbs + fat > 0

  const macro = (label: string, value: string, set: (v: string) => void, color: string) => (
    <label className="block">
      <span className={`mb-1 block text-label ${color}`}>{label} (g)</span>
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
      <div className="grid grid-cols-3 gap-2">
        {macro(t('Protein'), p, setP, 'text-protein')}
        {macro(t('Carbs'), c, setC, 'text-carbs')}
        {macro(t('Fat'), f, setF, 'text-fat')}
      </div>
      <label className="block">
        <span className="mb-1 flex items-center justify-between text-label text-muted">
          <span>{t('Calories ({unit})')}</span>
          {kcalOverride != null ? (
            <button type="button" className="flex items-center gap-1 text-accent" onClick={() => setKcalOverride(null)}>
              <IconReset width={16} height={16} />
              {t('from macros ({n})', { n: roundE(computed) })}
            </button>
          ) : (
            <span>{t('= 4·P + 4·C + 9·F')}</span>
          )}
        </span>
        <NumInput
          className={`field text-right text-body font-semibold tabular-nums ${kcalOverride != null ? 'border-focus' : ''}`}
          inputMode="numeric"
          value={kcalOverride ?? String(roundE(computed))}
          onChange={setKcalOverride}
          aria-label={t('Calories')}
          unit={eu()}
          ops={false}
        />
      </label>
      <input className="field" placeholder={t('Name (optional)')} value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn btn-primary w-full" type="submit" disabled={!valid}>
        {t('Log {n} {unit}', { n: roundE(calories) })}
      </button>
    </form>
  )
}
