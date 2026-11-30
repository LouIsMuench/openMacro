import { addDays } from '../dates'
import { defaultAmount } from '../foodLog'
import type { FoodItem, FoodLogEntry, ISODate, SavedMeal } from '../types'
import { words } from './match'

/** One food sent for "What fits?" (F3): name, nutrition per 100 g and the usual amount — nothing else. */
export interface Candidate {
  id: string
  name: string
  per100g: { kcal: number; p: number; f: number; c: number }
  usual: { qty: number; unit: string; grams: number }
}

const MAX_CANDIDATES_SENT = 40
/** Places kept for foods named in the question and for foods rich in the open macro. */
const MAX_NAME_HITS = 15
const MAX_MACRO_HITS = 10
/** Shorter words of a question ("mit", "and", "the") never pick a food. */
const MIN_QUESTION_WORD = 4
const KCAL_PER_G = { protein: 4, fat: 9, carbs: 4 } as const
const r1 = (v: number | null | undefined) => Math.round((v ?? 0) * 10) / 10

export type FocusMacro = keyof typeof KCAL_PER_G
export interface CandidateOptions {
  /** The user's own words: foods whose name shares a word with them come first. */
  question?: string
  /** The macro asked for (or the largest open one): foods with the highest share of kcal from it come next. */
  macro?: FocusMacro | null
  limit?: number
}

/** Share of a food's kcal that comes from `macro` (0 without kcal). */
const macroShare = (f: FoodItem, macro: FocusMacro) => {
  const kcal = f.per100g?.calories ?? 0
  return kcal > 0 ? ((f.per100g?.[macro] ?? 0) * KCAL_PER_G[macro]) / kcal : 0
}

/**
 * The foods the model may choose from (6.2, R36): own catalog without quick entries, with nutrition. Usage score =
 * logCount (capped at 50) + 20 for a favourite + 20 when logged in the last 28 days + 10 when part of a saved
 * meal. The places are filled in this order: up to 15 foods named in the question, up to 10 with the highest share
 * of kcal from the focus macro, then by usage score — each group by usage score, together at most `limit`. Sent
 * sorted by name (the score order would tell the provider how often each food is eaten). Saved meals are not sent
 * themselves.
 */
export function buildCandidates(foods: FoodItem[], meals: SavedMeal[], logs: FoodLogEntry[], today: ISODate, opts: CandidateOptions = {}): Candidate[] {
  const limit = opts.limit ?? MAX_CANDIDATES_SENT
  const since = addDays(today, -27)
  const recent = new Set(logs.filter((l) => l.foodId && l.date >= since && l.date <= today).map((l) => l.foodId))
  const inMeal = new Set(meals.flatMap((m) => m.items.map((i) => i.foodId)))
  const byUsage = foods
    .filter((f) => !f.isQuickAdd && f.per100g && f.per100g.calories != null)
    .map((f) => ({
      f,
      score: Math.min(50, f.logCount) + (f.favorite ? 20 : 0) + (recent.has(f.id) ? 20 : 0) + (inMeal.has(f.id) ? 10 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.f.name.localeCompare(b.f.name))
    .map((x) => x.f)

  const chosen = new Set<FoodItem>()
  const take = (list: FoodItem[], max: number) => {
    let n = 0
    for (const f of list) {
      if (chosen.size >= limit || n >= max) return
      if (!chosen.has(f)) {
        chosen.add(f)
        n++
      }
    }
  }
  const asked = new Set(words(opts.question ?? '').filter((w) => w.length >= MIN_QUESTION_WORD))
  if (asked.size)
    take(
      byUsage.filter((f) => words(f.name).some((w) => asked.has(w))),
      MAX_NAME_HITS,
    )
  const macro = opts.macro
  if (macro) {
    // Stable sort: equal shares keep the usage order.
    take(
      byUsage.filter((f) => macroShare(f, macro) > 0).sort((a, b) => macroShare(b, macro) - macroShare(a, macro)),
      MAX_MACRO_HITS,
    )
  }
  take(byUsage, limit)

  return [...chosen]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => {
      const { amount, portion } = defaultAmount(f)
      return {
        id: f.id,
        name: f.name.slice(0, 80),
        per100g: { kcal: r1(f.per100g!.calories), p: r1(f.per100g!.protein), f: r1(f.per100g!.fat), c: r1(f.per100g!.carbs) },
        usual: { qty: r1(amount), unit: portion.label, grams: r1(amount * portion.grams) },
      }
    })
}
