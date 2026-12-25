import { defaultAmount, foodAtGrams } from './foodLog'
import type { Rest, RestTargets } from './ai/quick'
import { quickChips } from './ai/quick'
import type { FoodItem, Nutrients, Portion } from './types'

/** The macros a suggestion can be built around. */
export type FitMacro = 'protein' | 'fat' | 'carbs'
const KCAL_PER_G: Record<FitMacro, number> = { protein: 4, fat: 9, carbs: 4 }

/** A food from the own catalog with the amount that fits what is left today. */
export interface Fit {
  food: FoodItem
  /** Amount in `portion` units, rounded to something you would actually weigh out. */
  qty: number
  portion: Portion
  grams: number
  core: Nutrients
}

/** Below this the suggestion is not worth logging, above it the unit gets silly. */
const MIN_GRAMS = 5
const MAX_GRAMS = 1000

/** Share of a food's energy that comes from `macro` (0 without energy). */
export const macroShare = (food: FoodItem, macro: FitMacro): number => {
  const kcal = food.per100g?.calories ?? 0
  return kcal > 0 ? ((food.per100g?.[macro] ?? 0) * KCAL_PER_G[macro]) / kcal : 0
}

/**
 * The macro the day is furthest behind on, by the same rule as the quick chips (at least 10 g / 20 g / 8 g and a
 * tenth of its target left, largest relative gap first). null when nothing is open: then only the calories count.
 */
export function openMacro(rest: Rest, targets: RestTargets): FitMacro | null {
  const chip = quickChips(rest, targets).find((c) => c.kind === 'protein' || c.kind === 'carbs' || c.kind === 'fat')
  return chip ? (chip.kind as FitMacro) : null
}

/** Rounds an amount the way the unit asks for it: grams and millilitres whole, own units in halves. */
const roundQty = (qty: number, portion: Portion, round = Math.round) => (portion.grams === 1 ? round(qty) : round(qty * 2) / 2)

/**
 * How much of `food` fills `macro` (or, without one, the remaining calories) without going over the calories
 * that are left. null when that amount is too small or too large to suggest.
 */
export function amountThatFits(food: FoodItem, rest: Rest, macro: FitMacro | null): Fit | null {
  const per = food.per100g
  if (!per?.calories) return null
  const want = macro ? (per[macro] ?? 0) : per.calories
  if (!want || want <= 0) return null
  const needed = macro ? rest[macro] : rest.kcal
  if (needed <= 0) return null
  const byNeed = (needed / want) * 100
  const byKcal = rest.kcal > 0 ? (rest.kcal / per.calories) * 100 : 0
  const { amount: usual, portion: usualPortion } = defaultAmount(food)
  // A suggestion is a portion, not the whole day: at most the usual serving. Without it, an empty day asks for the
  // entire open macro from one food (kilos of quark).
  const grams = Math.min(byNeed, byKcal, usual * usualPortion.grams)
  if (!(grams >= MIN_GRAMS) || grams > MAX_GRAMS) return null
  const portion = usualPortion
  // Down for the calories, or half a unit could go over what is left (the epsilon absorbs float noise like 1.9999…).
  const most = roundQty(byKcal / portion.grams + 1e-9, portion, Math.floor)
  const qty = Math.min(roundQty(grams / portion.grams, portion), most)
  if (qty <= 0) return null
  const real = qty * portion.grams
  if (real < MIN_GRAMS || real > MAX_GRAMS) return null
  return { food, qty, portion, grams: Math.round(real * 10) / 10, core: foodAtGrams(food, real).core }
}

/**
 * Foods from the own catalog that fit what is left today, best first – without any model: for an open macro the
 * foods you log often that carry it with few calories come first, otherwise simply the ones you log most. Quick entries and
 * foods without nutrition are left out; so is every food already on today's plate (`skipIds`).
 */
export function fittingFoods(
  foods: FoodItem[],
  rest: Rest,
  targets: RestTargets,
  { limit = 6, skipIds = [] as string[] }: { limit?: number; skipIds?: string[] } = {},
): { macro: FitMacro | null; fits: Fit[] } {
  const macro = openMacro(rest, targets)
  const skip = new Set(skipIds)
  const fits: Fit[] = []
  for (const food of foods) {
    if (food.isQuickAdd || skip.has(food.id)) continue
    const fit = amountThatFits(food, rest, macro)
    if (fit) fits.push(fit)
  }
  // What you eat often counts as much as how well it fits: by share alone, protein powders fill the whole list.
  // The logarithm keeps a daily staple without the macro (oats, rice) from winning by habit. Never logged = 0 = last.
  const score = (f: FoodItem) => (macro ? macroShare(f, macro) : 1) * Math.log2(1 + f.logCount)
  fits.sort((a, b) => {
    const s = score(b.food) - score(a.food)
    if (Math.abs(s) > 0.001) return s
    if (macro) {
      const d = macroShare(b.food, macro) - macroShare(a.food, macro)
      if (Math.abs(d) > 0.001) return d
    }
    return b.food.logCount - a.food.logCount || a.food.name.localeCompare(b.food.name)
  })
  return { macro, fits: fits.slice(0, limit) }
}
