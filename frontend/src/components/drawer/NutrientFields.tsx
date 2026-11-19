import { t } from '../../i18n'
import { eu } from '../../lib/format'
import { IconInfo } from '../icons'
import { NumInput } from '../Numpad'
import { FieldLabel } from '../ui/FieldLabel'

/** "Check this value" under a field (4.4: text with an info icon, no colour). */
export function FieldFlag({ id, text }: { id: string; text?: string }) {
  if (!text) return null
  return (
    <span id={id} className="mt-1 flex gap-1 text-label text-text">
      <IconInfo width={16} height={16} className="mt-0.5 shrink-0" aria-hidden />
      {text}
    </span>
  )
}

export type NutrientValues = { kcal: string; protein: string; fat: string; carbs: string }

/**
 * Energy, protein, fat and carbs per 100 g as four fields in one row (food editor, "Edit nutrition"). Each field is
 * named by its visible label; energy is typed in the chosen unit and shows the macro energy as placeholder.
 * `flags` marks fields to check (described by the flag text, ids from `flagId`).
 */
export function NutrientFields({
  values,
  onChange,
  kcalPlaceholder,
  flags = {},
  flagId = '',
}: {
  values: NutrientValues
  onChange(values: NutrientValues): void
  kcalPlaceholder: string
  flags?: Partial<Record<keyof NutrientValues, string>>
  flagId?: string
}) {
  const fields = [
    ['kcal', eu(), ''],
    ['protein', t('Protein'), '!text-protein'],
    ['fat', t('Fat'), '!text-fat'],
    ['carbs', t('Carbs'), '!text-carbs'],
  ] as const
  return (
    // The last column is a little wider, so a long carbs label ("Kohlenhydrate") fits at phone width.
    <div className="grid grid-cols-[1fr_1fr_1fr_1.25fr] gap-2">
      {fields.map(([k, label, color]) => (
        <div key={k} className="min-w-0">
          <label className="block">
            <FieldLabel text={label} className={color} />
            <NumInput
              className="field text-right tabular-nums"
              label={label}
              value={values[k]}
              onChange={(v) => onChange({ ...values, [k]: v })}
              placeholder={k === 'kcal' ? kcalPlaceholder : '0'}
              aria-describedby={flags[k] ? `${flagId}-${k}` : undefined}
            />
          </label>
          <FieldFlag id={`${flagId}-${k}`} text={flags[k]} />
        </div>
      ))}
    </div>
  )
}
