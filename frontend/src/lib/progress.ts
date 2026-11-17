import { deriveSeries, type AppData, type DerivedSeries } from './appState'
import { computeCoachedTargets, manualTargets, type MacroTargets } from './coachedProgram'
import type { ISODate } from './types'
import { effectiveGoalRate } from './program'

export interface MacroProgress {
  eaten: number
  target: number
  /** target − eaten, never negative. */
  remaining: number
  /** eaten − target, never negative (shown neutrally — adherence-neutral UI). */
  over: number
  /** Bar fill 0..1 (clamped). */
  fraction: number
}

export function macroProgress(eaten: number, target: number): MacroProgress {
  const t = Math.max(0, target)
  return {
    eaten,
    target: t,
    remaining: Math.max(0, t - eaten),
    over: Math.max(0, eaten - t),
    fraction: t > 0 ? Math.min(1, Math.max(0, eaten / t)) : 0,
  }
}

/** Latest expenditure and trend weight of a derived series (what check-ins and targets are based on). */
export function latestBasis(s: Pick<DerivedSeries, 'baseTdee' | 'trendWeight'>): { tdee: number; trendWeight: number } | null {
  const tdee = s.baseTdee.at(-1)
  const trendWeight = [...s.trendWeight].reverse().find((w) => w != null)
  return tdee == null || trendWeight == null ? null : { tdee, trendWeight }
}

/**
 * Targets for display: manual targets win; otherwise the last check-in's targets if any, otherwise derived on
 * the fly from the current expenditure & trend weight with the configured goal (Pure Coached Mode).
 */
export function currentTargets(data: AppData, today: ISODate, series: DerivedSeries = deriveSeries(data, today)): MacroTargets | null {
  // Manual mode wins over the coached targets (the check-in does not change them).
  if (data.settings.manualTargets) return manualTargets(data.settings.manualTargets, latestBasis(series)?.tdee)
  if (data.targets) return data.targets
  const basis = latestBasis(series)
  if (!basis) return null
  return computeCoachedTargets({
    currentBaseTdee: basis.tdee,
    currentTrendWeight: basis.trendWeight,
    goalRatePctPerWeek: effectiveGoalRate(data.settings.goalRatePctPerWeek, data.settings.dietBreak, today),
    proteinGPerKg: data.settings.proteinGPerKg,
    fatCalorieShare: data.settings.fatCalorieShare,
  })
}

export interface DayAfterRow {
  before: number
  added: number
  after: number
  target: number
  /** Bar fills 0..1 for what was eaten and for the day including the new food (neutral above 1). */
  fracBefore: number
  fracAfter: number
}

/** The day if this food is logged: per macro eaten so far, added, total and target. */
export function dayAfter(
  eaten: Record<'calories' | 'protein' | 'fat' | 'carbs', number>,
  add: Partial<Record<'calories' | 'protein' | 'fat' | 'carbs', number | null>>,
  targets: { kcal: number; proteinG: number; fatG: number; carbsG: number },
): Record<'calories' | 'protein' | 'fat' | 'carbs', DayAfterRow> {
  const row = (before: number, added: number, target: number): DayAfterRow => {
    const after = before + added
    const t = Math.max(0, target)
    return { before, added, after, target: t, fracBefore: t ? Math.min(1, before / t) : 0, fracAfter: t ? Math.min(1, after / t) : 0 }
  }
  return {
    calories: row(eaten.calories, add.calories ?? 0, targets.kcal),
    protein: row(eaten.protein, add.protein ?? 0, targets.proteinG),
    fat: row(eaten.fat, add.fat ?? 0, targets.fatG),
    carbs: row(eaten.carbs, add.carbs ?? 0, targets.carbsG),
  }
}
