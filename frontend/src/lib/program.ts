import type { MacroTargets } from './coachedProgram'
import { addDays } from './dates'
import type { ISODate } from './types'

/**
 * Custom programs (Phase 5.4, an optional extension of "Pure Coached Mode"): the weekly calorie budget stays
 * the same, but some weekdays get more and the others less. Protein and fat stay the same every day; the
 * difference goes to carbs. Plus a "diet break": maintenance for a few weeks, then the previous rate again.
 */

/** Monday-first kcal offsets that add up to 0 (uniform = all 0). */
export type WeekOffsets = [number, number, number, number, number, number, number]

export interface ProgramSettings {
  /** Weekdays (Mon = 0 … Sun = 6) with extra calories, and how many extra kcal on each of them. */
  highDays: number[]
  extraKcal: number
}

export const UNIFORM: WeekOffsets = [0, 0, 0, 0, 0, 0, 0]

/** +extra on the high days, the same total taken evenly from the other days (rounded, sum exactly 0). */
export function highDayOffsets(highDays: readonly number[], extraKcal: number): WeekOffsets {
  const high = new Set(highDays.filter((d) => d >= 0 && d < 7))
  if (!high.size || high.size === 7 || !extraKcal) return [...UNIFORM]
  const lows = 7 - high.size
  const total = Math.round(extraKcal) * high.size
  const per = Math.floor(total / lows)
  let rest = total - per * lows
  return Array.from({ length: 7 }, (_, d) => {
    if (high.has(d)) return Math.round(extraKcal)
    const take = per + (rest > 0 ? 1 : 0)
    if (rest > 0) rest--
    return -take
  }) as WeekOffsets
}

/** Daily targets Mon..Sun: kcal + offset, protein and fat unchanged, carbs absorb the difference (≥ 0). */
export function distributeWeekly(base: MacroTargets, offsets: WeekOffsets): MacroTargets[] {
  return offsets.map((off) => {
    const carbsG = Math.max(0, Math.round(base.carbsG + off / 4))
    const kcal = base.kcal + (carbsG - base.carbsG) * 4
    return { ...base, kcal, carbsG, deltaKcal: base.deltaKcal + (kcal - base.kcal) }
  })
}

/** Monday-first weekday index (0 = Mon … 6 = Sun) of an ISO date. */
export const weekdayIndex = (date: ISODate): number => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7

/** Targets for one date under a program (uniform when there is none). */
export function targetsForDate(base: MacroTargets, program: ProgramSettings | undefined, date: ISODate): MacroTargets {
  if (!program) return base
  return distributeWeekly(base, highDayOffsets(program.highDays, program.extraKcal))[weekdayIndex(date)]
}

// ---------------------------------------------------------------- diet break

export interface DietBreak {
  /** First day after the break. */
  until: ISODate
  /** Goal rate (% / week) to return to. */
  resumeRate: number
}

export function startDietBreak(currentRate: number, weeks: number, today: ISODate): DietBreak {
  return { until: addDays(today, Math.max(1, Math.round(weeks)) * 7), resumeRate: currentRate }
}

/** Goal rate that applies today: 0 during a diet break, otherwise the configured one. */
export function effectiveGoalRate(rate: number, dietBreak: DietBreak | undefined, today: ISODate): number {
  return dietBreak && today < dietBreak.until ? 0 : rate
}

/** After the break: the previous rate again and the break cleared (null = nothing to change). */
export function endDietBreakIfOver(dietBreak: DietBreak | undefined, today: ISODate): { rate: number } | null {
  return dietBreak && today >= dietBreak.until ? { rate: dietBreak.resumeRate } : null
}
