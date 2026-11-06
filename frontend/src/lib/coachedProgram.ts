export const KCAL_PER_KG = 7500

export interface CoachedProgramInput {
  currentBaseTdee: number
  currentTrendWeight: number
  /** e.g. -0.5 cut, 0 maintain, +0.25 bulk (% of body weight per week). */
  goalRatePctPerWeek: number
  proteinGPerKg?: number
  fatCalorieShare?: number
  /** Minimum fat in g per kg body weight. */
  fatFloorGPerKg?: number
}

export interface MacroTargets {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  /** Daily energy delta vs. expenditure that produced `kcal`. */
  deltaKcal: number
}

/** Pure Coached Mode: one uniform target for all 7 weekdays. */
export function computeCoachedTargets({
  currentBaseTdee,
  currentTrendWeight: w,
  goalRatePctPerWeek,
  proteinGPerKg = 2.2,
  fatCalorieShare = 0.25,
  fatFloorGPerKg = 0.7,
}: CoachedProgramInput): MacroTargets {
  const deltaKcal = ((goalRatePctPerWeek / 100) * w * KCAL_PER_KG) / 7
  const kcal = Math.round(currentBaseTdee + deltaKcal)
  const proteinG = Math.round(proteinGPerKg * w)
  const fatG = Math.round(Math.max(fatFloorGPerKg * w, (fatCalorieShare * kcal) / 9))
  const carbsG = Math.round(Math.max(0, (kcal - 4 * proteinG - 9 * fatG) / 4))
  return { kcal, proteinG, fatG, carbsG, deltaKcal }
}

/** Uniform weekly schedule (Mon..Sun) of identical targets. */
export function weeklyTargets(input: CoachedProgramInput): MacroTargets[] {
  const t = computeCoachedTargets(input)
  return Array.from({ length: 7 }, () => ({ ...t }))
}

export type Sex = 'male' | 'female'

/** Mifflin-St Jeor BMR (kcal/day). */
export function mifflinStJeor({ sex, ageYears, heightCm, weightKg }: { sex: Sex; ageYears: number; heightCm: number; weightKg: number }): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === 'male' ? 5 : -161)
}

export const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
} as const
export type ActivityLevel = keyof typeof ACTIVITY_FACTORS

/** Initial expenditure estimate for fresh onboarding. */
export function initialExpenditure(args: Parameters<typeof mifflinStJeor>[0] & { activity: ActivityLevel }): number {
  return Math.round(mifflinStJeor(args) * ACTIVITY_FACTORS[args.activity])
}

export interface ManualTargets {
  kcal: number
  proteinG: number
  fatG: number
}

/**
 * Manual mode (instead of the coached program): you set calories, protein and fat yourself; carbs fill the
 * rest (never negative). `deltaKcal` is relative to the current expenditure when known.
 */
export function manualTargets(m: ManualTargets, currentBaseTdee?: number | null): MacroTargets {
  const kcal = Math.max(0, Math.round(m.kcal))
  const proteinG = Math.max(0, Math.round(m.proteinG))
  const fatG = Math.max(0, Math.round(m.fatG))
  const carbsG = Math.round(Math.max(0, (kcal - 4 * proteinG - 9 * fatG) / 4))
  return { kcal, proteinG, fatG, carbsG, deltaKcal: currentBaseTdee != null ? kcal - currentBaseTdee : 0 }
}

/**
 * Lowest fat share (of the calorie target) that still means something: below it the 0.7 g/kg floor wins anyway.
 * Rounded up to whole percent, never below `min`.
 */
export function minFatShare(trendWeight: number, kcal: number, floorGPerKg = 0.7, min = 0.15): number {
  if (!(kcal > 0) || !(trendWeight > 0)) return min
  return Math.max(min, Math.ceil(((floorGPerKg * trendWeight * 9) / kcal) * 100) / 100)
}
