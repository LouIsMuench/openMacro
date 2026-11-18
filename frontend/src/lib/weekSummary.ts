import { addDays, daysBetween, weekdayIndex } from './dates'
import type { ISODate } from './types'

/** Data for the week list: one row per day plus the week's totals. Pure, no clock access (`today` is passed in). */

export type MacroKey = 'calories' | 'protein' | 'fat' | 'carbs'
export const MACRO_KEYS: MacroKey[] = ['calories', 'protein', 'fat', 'carbs']

export interface WeekDay {
  date: ISODate
  isToday: boolean
  /** date > today */
  isFuture: boolean
  /** calories > 0 */
  hasData: boolean
  /** 0 when nothing is logged. */
  eaten: Record<MacroKey, number>
  /** null when the day has no targets. */
  target: Record<MacroKey, number> | null
  /** eaten / target; 0 when the target is missing or 0. Not capped at 1. */
  ratio: Record<MacroKey, number>
}

export interface WeekSummary {
  /** Always 7, Monday to Sunday. */
  days: WeekDay[]
  isCurrentWeek: boolean
  /** Sum over the days up to and including today. */
  eaten: Record<MacroKey, number>
  /** Sum of all 7 daily targets; null when one of them is missing. */
  target: Record<MacroKey, number> | null
  /** Mean over the days with data that are not in the future; null without such days. */
  average: Record<MacroKey, number> | null
  loggedDays: number
}

type DayValues = { calories?: number | null; protein?: number | null; fat?: number | null; carbs?: number | null }
type Targets = { kcal: number; proteinG: number; fatG: number; carbsG: number }

const zero = (): Record<MacroKey, number> => ({ calories: 0, protein: 0, fat: 0, carbs: 0 })

/**
 * A day counts as logged for the week list and the weekly report when it has any calories – partial days
 * included. The expenditure engine and the check-in use the stricter `hasValidCalories` (lib/cleaning.ts).
 */
export const hasLoggedCalories = (d: { calories?: number | null }): boolean => (d.calories ?? 0) > 0

export function weekSummary(
  week: ISODate[],
  days: Record<ISODate, DayValues | undefined>,
  targetsFor: (d: ISODate) => Targets | null,
  today: ISODate,
): WeekSummary {
  const rows: WeekDay[] = week.map((date) => {
    const v = days[date]
    const eaten = { calories: v?.calories ?? 0, protein: v?.protein ?? 0, fat: v?.fat ?? 0, carbs: v?.carbs ?? 0 }
    const t = targetsFor(date)
    const target = t ? { calories: t.kcal, protein: t.proteinG, fat: t.fatG, carbs: t.carbsG } : null
    const ratio = zero()
    for (const k of MACRO_KEYS) ratio[k] = target && target[k] > 0 ? eaten[k] / target[k] : 0
    return { date, isToday: date === today, isFuture: date > today, hasData: hasLoggedCalories(eaten), eaten, target, ratio }
  })

  const eaten = zero()
  for (const d of rows) if (!d.isFuture) for (const k of MACRO_KEYS) eaten[k] += d.eaten[k]

  let target: Record<MacroKey, number> | null = zero()
  for (const d of rows) {
    if (!d.target) {
      target = null
      break
    }
    for (const k of MACRO_KEYS) target[k] += d.target[k]
  }

  const logged = rows.filter((d) => d.hasData && !d.isFuture)
  let average: Record<MacroKey, number> | null = null
  if (logged.length) {
    average = zero()
    for (const d of logged) for (const k of MACRO_KEYS) average[k] += d.eaten[k]
    for (const k of MACRO_KEYS) average[k] /= logged.length
  }

  return { days: rows, isCurrentWeek: week.includes(today), eaten, target, average, loggedDays: logged.length }
}

/** ISO-8601 calendar week: weeks start on Monday, week 1 is the one with the year's first Thursday. */
export function isoWeekNumber(date: ISODate): number {
  const thursday = addDays(date, 3 - weekdayIndex(date))
  const jan1 = `${thursday.slice(0, 4)}-01-01`
  return Math.floor(daysBetween(jan1, thursday) / 7) + 1
}
