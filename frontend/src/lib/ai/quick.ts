import { PLAN_MIN_KCAL } from './dayPlan'

/**
 * F3 quick chips (R42): built from today's rest, not fixed. Only open macros, the largest relative gap
 * (rest ÷ target) first, with the concrete number. Pure.
 */
/** What is left today (may be negative). */
export interface Rest {
  kcal: number
  protein: number
  fat: number
  carbs: number
}
/** The day's targets the rest is measured against. */
export interface RestTargets {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
}

/** Today's rest: targets minus what was eaten. */
export const restOf = (targets: RestTargets, eaten: Record<'calories' | 'protein' | 'fat' | 'carbs', number>): Rest => ({
  kcal: targets.kcal - eaten.calories,
  protein: targets.proteinG - eaten.protein,
  fat: targets.fatG - eaten.fat,
  carbs: targets.carbsG - eaten.carbs,
})

export type QuickChip =
  | { kind: 'day' }
  | { kind: 'protein'; g: number }
  | { kind: 'carbs'; g: number }
  | { kind: 'fat'; g: number }
  | { kind: 'snack'; kcal: number }

/** A macro counts as open when at least this many grams and at least a tenth of its target are left. */
const OPEN_MIN_G = { protein: 10, carbs: 20, fat: 8 } as const
const OPEN_MIN_SHARE = 0.1
/** "A snack of about …" is never larger than this. */
const SNACK_MAX_KCAL = 300
const SNACK_MIN_KCAL = 100

const round10 = (n: number) => Math.round(n / 10) * 10

export function quickChips(rest: Rest, targets: RestTargets): QuickChip[] {
  const macros: { chip: QuickChip; gap: number }[] = []
  const add = (kind: 'protein' | 'carbs' | 'fat', left: number, target: number) => {
    if (left >= OPEN_MIN_G[kind] && target > 0 && left / target >= OPEN_MIN_SHARE) macros.push({ chip: { kind, g: Math.round(left) }, gap: left / target })
  }
  add('protein', rest.protein, targets.proteinG)
  add('carbs', rest.carbs, targets.carbsG)
  add('fat', rest.fat, targets.fatG)
  macros.sort((a, b) => b.gap - a.gap) // stable: protein, carbs, fat on a tie

  const chips: QuickChip[] = []
  if (rest.kcal >= PLAN_MIN_KCAL) chips.push({ kind: 'day' })
  chips.push(...macros.map((m) => m.chip))
  if (rest.kcal >= SNACK_MIN_KCAL) chips.push({ kind: 'snack', kcal: Math.min(SNACK_MAX_KCAL, round10(rest.kcal)) })
  return chips
}

/** The question sent to the model for a chip: fixed English text with the number. */
export function chipQuestion(chip: QuickChip): string {
  switch (chip.kind) {
    case 'day':
      return 'Plan the rest of the day'
    case 'protein':
      return `About ${chip.g} g more protein`
    case 'carbs':
      return `Fill the remaining carbs (about ${chip.g} g)`
    case 'fat':
      return `About ${chip.g} g more fat`
    case 'snack':
      return `A snack of about ${chip.kcal} kcal`
  }
}
