import { t } from '../../i18n'
import { labelFlagFields, labelValues } from '../../lib/ai/label'
import { checkLabel, type LabelHint } from '../../lib/ai/plausibility'
import type { LabelResult } from '../../lib/ai/schemas'
import type { FoodPrefill } from '../../store/useUI'

function hintText(h: LabelHint): string {
  switch (h.kind) {
    case 'energy':
      return t('Energy does not match the macros ({a} vs. {b} kcal).', { a: h.label, b: h.macros })
    case 'over100':
      return t('A value is above 100 g per 100 g.')
    case 'sum':
      return t('Protein, carbs and fat add up to more than 100 g.')
    case 'kcal900':
      return t('More than 900 kcal per 100 g.')
    case 'negative':
      return t('A value is below zero.')
  }
}

/**
 * The editor's starting values from a label photo (6.4 step 5–6): the numbers from `lib/ai/label`, the plausibility
 * hints as text, and "Check this value" on every field the model was unsure about or a hint points at.
 */
export function labelToPrefill(label: LabelResult, barcode?: string): FoodPrefill {
  const hints = checkLabel(label)
  const flags: FoodPrefill['flags'] = {}
  for (const field of labelFlagFields(label, hints)) flags[field] = t('Check this value')
  return { ...labelValues(label, barcode), fromPhoto: true, hints: hints.map(hintText), flags }
}
