import type { FoodLogEntry } from './types'

/**
 * Micronutrient catalogue. Keys are the column names of the spreadsheet export format (also used for entries created
 * in openMacro), except `fiber` / `alcohol`, which are core fields.
 *
 * Reference values: US NIH Dietary Reference Intakes for adults 19–50 (RDA/AI; [male, female]),
 * upper limits for sodium (CDRR) and caffeine; added sugar, saturated and trans fat as share of energy
 * (WHO / Dietary Guidelines). Shown neutrally — a marker, never a warning colour.
 */

export type NutrientGroup = 'General' | 'Carbohydrates' | 'Fats' | 'Vitamins' | 'Minerals' | 'Amino Acids'
export const NUTRIENT_GROUPS: NutrientGroup[] = ['General', 'Carbohydrates', 'Fats', 'Vitamins', 'Minerals', 'Amino Acids']

export type TargetKind = 'min' | 'max'
export interface TargetContext {
  kcal: number
  sex: 'male' | 'female'
  weightKg: number | null
}

type Target =
  | { kind: TargetKind; value: [number, number] } // [male, female]
  | { kind: TargetKind; perKcal: number } // amount per 1000 kcal of the calorie target
  | { kind: TargetKind; energyShare: number; kcalPerUnit: number } // share of kcal target, converted to grams
  | { kind: TargetKind; perKg: number } // per kg body weight (mg/kg → converted to g by `unit`)

export interface NutrientDef {
  key: string
  label: string
  unit: 'g' | 'mg' | 'mcg'
  group: NutrientGroup
  target?: Target
}

const both = (v: number): [number, number] => [v, v]

export const NUTRIENTS: NutrientDef[] = [
  { key: 'fiber', label: 'Fiber', unit: 'g', group: 'General', target: { kind: 'min', perKcal: 14 } },
  { key: 'Water (g)', label: 'Water (from food)', unit: 'g', group: 'General' },
  { key: 'alcohol', label: 'Alcohol', unit: 'g', group: 'General' },
  { key: 'Caffeine (mg)', label: 'Caffeine', unit: 'mg', group: 'General', target: { kind: 'max', value: both(400) } },
  { key: 'Cholesterol (mg)', label: 'Cholesterol', unit: 'mg', group: 'General' },

  { key: 'Sugars (g)', label: 'Sugars', unit: 'g', group: 'Carbohydrates' },
  { key: 'Sugars Added (g)', label: 'Added Sugars', unit: 'g', group: 'Carbohydrates', target: { kind: 'max', energyShare: 0.1, kcalPerUnit: 4 } },
  { key: 'Starch (g)', label: 'Starch', unit: 'g', group: 'Carbohydrates' },

  { key: 'Saturated Fat (g)', label: 'Saturated Fat', unit: 'g', group: 'Fats', target: { kind: 'max', energyShare: 0.1, kcalPerUnit: 9 } },
  { key: 'Monounsaturated Fat (g)', label: 'Monounsaturated', unit: 'g', group: 'Fats' },
  { key: 'Polyunsaturated Fat (g)', label: 'Polyunsaturated', unit: 'g', group: 'Fats' },
  { key: 'Trans Fat (g)', label: 'Trans Fat', unit: 'g', group: 'Fats', target: { kind: 'max', energyShare: 0.01, kcalPerUnit: 9 } },
  { key: 'Omega-3 (g)', label: 'Omega-3', unit: 'g', group: 'Fats', target: { kind: 'min', value: [1.6, 1.1] } },
  { key: 'Omega-3 ALA (g)', label: 'Omega-3 ALA', unit: 'g', group: 'Fats' },
  { key: 'Omega-3 EPA (g)', label: 'Omega-3 EPA', unit: 'g', group: 'Fats' },
  { key: 'Omega-3 DHA (g)', label: 'Omega-3 DHA', unit: 'g', group: 'Fats' },
  { key: 'Omega-6 (g)', label: 'Omega-6', unit: 'g', group: 'Fats', target: { kind: 'min', value: [17, 12] } },

  { key: 'Vitamin A (mcg)', label: 'Vitamin A', unit: 'mcg', group: 'Vitamins', target: { kind: 'min', value: [900, 700] } },
  { key: 'B1, Thiamine (mg)', label: 'B1 (Thiamine)', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: [1.2, 1.1] } },
  { key: 'B2, Riboflavin (mg)', label: 'B2 (Riboflavin)', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: [1.3, 1.1] } },
  { key: 'B3, Niacin (mg)', label: 'B3 (Niacin)', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: [16, 14] } },
  { key: 'B5, Pantothenic Acid (mg)', label: 'B5 (Pantothenic Acid)', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: both(5) } },
  { key: 'B6, Pyridoxine (mg)', label: 'B6', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: both(1.3) } },
  { key: 'B12, Cobalamin (mcg)', label: 'B12', unit: 'mcg', group: 'Vitamins', target: { kind: 'min', value: both(2.4) } },
  { key: 'Folate (mcg)', label: 'Folate', unit: 'mcg', group: 'Vitamins', target: { kind: 'min', value: both(400) } },
  { key: 'Choline (mg)', label: 'Choline', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: [550, 425] } },
  { key: 'Vitamin C (mg)', label: 'Vitamin C', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: [90, 75] } },
  { key: 'Vitamin D (mcg)', label: 'Vitamin D', unit: 'mcg', group: 'Vitamins', target: { kind: 'min', value: both(15) } },
  { key: 'Vitamin E (mg)', label: 'Vitamin E', unit: 'mg', group: 'Vitamins', target: { kind: 'min', value: both(15) } },
  { key: 'Vitamin K (mcg)', label: 'Vitamin K', unit: 'mcg', group: 'Vitamins', target: { kind: 'min', value: [120, 90] } },

  { key: 'Calcium (mg)', label: 'Calcium', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: both(1000) } },
  { key: 'Iron (mg)', label: 'Iron', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: [8, 18] } },
  { key: 'Magnesium (mg)', label: 'Magnesium', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: [420, 320] } },
  { key: 'Phosphorus (mg)', label: 'Phosphorus', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: both(700) } },
  { key: 'Potassium (mg)', label: 'Potassium', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: [3400, 2600] } },
  { key: 'Sodium (mg)', label: 'Sodium', unit: 'mg', group: 'Minerals', target: { kind: 'max', value: both(2300) } },
  { key: 'Zinc (mg)', label: 'Zinc', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: [11, 8] } },
  { key: 'Copper (mg)', label: 'Copper', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: both(0.9) } },
  { key: 'Manganese (mg)', label: 'Manganese', unit: 'mg', group: 'Minerals', target: { kind: 'min', value: [2.3, 1.8] } },
  { key: 'Selenium (mcg)', label: 'Selenium', unit: 'mcg', group: 'Minerals', target: { kind: 'min', value: both(55) } },

  // WHO/FAO/UNU 2007 adult requirements (mg per kg body weight per day).
  { key: 'Leucine (g)', label: 'Leucine', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 39 } },
  { key: 'Isoleucine (g)', label: 'Isoleucine', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 20 } },
  { key: 'Valine (g)', label: 'Valine', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 26 } },
  { key: 'Lysine (g)', label: 'Lysine', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 30 } },
  { key: 'Threonine (g)', label: 'Threonine', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 15 } },
  { key: 'Tryptophan (g)', label: 'Tryptophan', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 4 } },
  { key: 'Histidine (g)', label: 'Histidine', unit: 'g', group: 'Amino Acids', target: { kind: 'min', perKg: 10 } },
  { key: 'Methionine (g)', label: 'Methionine', unit: 'g', group: 'Amino Acids' },
  { key: 'Cysteine (g)', label: 'Cysteine', unit: 'g', group: 'Amino Acids' },
  { key: 'Phenylalanine (g)', label: 'Phenylalanine', unit: 'g', group: 'Amino Acids' },
  { key: 'Tyrosine (g)', label: 'Tyrosine', unit: 'g', group: 'Amino Acids' },
]

export const nutrientByKey = (key: string) => NUTRIENTS.find((n) => n.key === key)

/** Amount of a nutrient in one entry, or null if the entry does not report it. */
export function entryNutrient(e: FoodLogEntry, key: string): number | null {
  if (key === 'fiber' || key === 'alcohol') return e[key] ?? null
  const v = e.micros?.[key]
  return v == null ? null : v
}

/** Carbs without fiber (one decimal); null without carbs. */
export function netCarbs(core: { carbs?: number | null; fiber?: number | null }): number | null {
  return core.carbs != null ? Math.round((core.carbs - (core.fiber ?? 0)) * 10) / 10 : null
}

export interface NutrientTotal {
  amount: number
  /**
   * Share of the day's calories coming from entries that report this nutrient (0..1). Low coverage means
   * the total is an underestimate (e.g. vitamins are only known for some foods).
   */
  coverage: number
}

export function sumNutrient(entries: FoodLogEntry[], key: string): NutrientTotal {
  let amount = 0,
    kcalWith = 0,
    kcalAll = 0,
    nWith = 0
  for (const e of entries) {
    const v = entryNutrient(e, key)
    const kcal = Math.max(0, e.calories ?? 0)
    kcalAll += kcal
    if (v != null) {
      amount += v
      kcalWith += kcal
      nWith++
    }
  }
  const coverage = kcalAll > 0 ? kcalWith / kcalAll : entries.length ? nWith / entries.length : 0
  return { amount: Math.round(amount * 1000) / 1000, coverage }
}

export interface ResolvedTarget {
  value: number
  kind: TargetKind
}

/** Daily reference value for a nutrient (null if none is defined or it needs missing context). */
export function nutrientTarget(def: NutrientDef, ctx: TargetContext): ResolvedTarget | null {
  const t = def.target
  if (!t) return null
  if ('value' in t) return { kind: t.kind, value: t.value[ctx.sex === 'female' ? 1 : 0] }
  if ('perKcal' in t) return { kind: t.kind, value: Math.round((ctx.kcal / 1000) * t.perKcal * 10) / 10 }
  if ('energyShare' in t) return { kind: t.kind, value: Math.round(((ctx.kcal * t.energyShare) / t.kcalPerUnit) * 10) / 10 }
  if (ctx.weightKg == null) return null
  const mg = t.perKg * ctx.weightKg
  return { kind: t.kind, value: def.unit === 'g' ? Math.round(mg / 100) / 10 : Math.round(mg) }
}

export interface NutrientGap {
  def: NutrientDef
  /** How much of the reference value the window reached (0 = none, 1 = reached). */
  share: number
  amount: number
  /** The reference value for the whole window (daily value × days). */
  target: number
  coverage: number
}

/** Below this share of the calories a nutrient is not judged. */
const MIN_COVERAGE = 0.5

/** Whether any nutrient with a minimum is known well enough to be judged: without one, "no gap" says nothing. */
export const hasKnownMinimum = (entries: FoodLogEntry[], ctx: TargetContext): boolean =>
  NUTRIENTS.some((def) => nutrientTarget(def, ctx)?.kind === 'min' && sumNutrient(entries, def.key).coverage >= MIN_COVERAGE)

/**
 * The nutrients with a minimum reference value that the window stayed furthest below, least first.
 * Only nutrients known for most of the window's calories are judged (`minCoverage`): below that the foods
 * simply do not report the value, and a bar would read as a shortfall that is none.
 */
export function nutrientGaps(
  entries: FoodLogEntry[],
  ctx: TargetContext,
  { days = 1, limit = 3, minCoverage = MIN_COVERAGE }: { days?: number; limit?: number; minCoverage?: number } = {},
): NutrientGap[] {
  const gaps: NutrientGap[] = []
  for (const def of NUTRIENTS) {
    const target = nutrientTarget(def, ctx)
    if (target?.kind !== 'min') continue
    const { amount, coverage } = sumNutrient(entries, def.key)
    if (coverage < minCoverage) continue
    const total = target.value * Math.max(1, days)
    const share = total > 0 ? amount / total : 1
    if (share >= 1) continue
    gaps.push({ def, share, amount, target: total, coverage })
  }
  return gaps.sort((a, b) => a.share - b.share || a.def.key.localeCompare(b.def.key)).slice(0, limit)
}
