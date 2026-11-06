import { emptyDay, upsertDay, type AppData } from './appState'
import { hasValidCalories, isPartialDay } from './cleaning'
import { deleteLogs, logsByDate } from './foodLog'
import type { DayLog, ISODate } from './types'

/** Pure operations behind the data managers (scale weight & nutrition history). */

export interface WeighInRow {
  date: ISODate
  kg: number
  fatPercent: number | null
}

export function listWeighIns(days: Record<ISODate, DayLog>): WeighInRow[] {
  return Object.values(days)
    .filter((d) => d.scaleWeight != null)
    .map((d) => ({ date: d.date, kg: d.scaleWeight!, fatPercent: d.fatPercent ?? null }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** Sets or clears (kg = null) a weigh-in; body fat is optional. */
export function setWeighIn(data: AppData, date: ISODate, kg: number | null, fatPercent: number | null = null, now = Date.now()): AppData {
  return upsertDay(data, date, { scaleWeight: kg, fatPercent: kg == null ? null : fatPercent }, now)
}

/**
 * How a day's nutrition is treated by the expenditure model:
 * - `counted`: complete day, feeds the model
 * - `partial`: auto-detected as partial (< 800 kcal), ignored
 * - `forcedComplete`: user marked a partial-looking day as complete
 * - `excluded`: user marked the day as incomplete
 */
export type NutritionStatus = 'counted' | 'partial' | 'forcedComplete' | 'excluded'

export function nutritionStatus(d: DayLog): NutritionStatus {
  if (d.markedIncomplete) return 'excluded'
  if (isPartialDay(d.calories)) return d.markedComplete ? 'forcedComplete' : 'partial'
  return 'counted'
}

export interface NutritionRow {
  date: ISODate
  calories: number
  protein: number | null
  fat: number | null
  carbs: number | null
  entries: number
  status: NutritionStatus
  counted: boolean
}

export function listNutritionDays(data: Pick<AppData, 'days' | 'foodLogs'>): NutritionRow[] {
  const byDate = logsByDate(data.foodLogs)
  return Object.values(data.days)
    .filter((d) => (d.calories ?? 0) > 0)
    .map((d) => ({
      date: d.date,
      calories: d.calories!,
      protein: d.protein,
      fat: d.fat,
      carbs: d.carbs,
      entries: byDate.get(d.date)?.length ?? 0,
      status: nutritionStatus(d),
      counted: hasValidCalories(d),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export type CompletionChoice = 'auto' | 'complete' | 'incomplete'

export function completionChoice(d: Pick<DayLog, 'markedComplete' | 'markedIncomplete'>): CompletionChoice {
  return d.markedIncomplete ? 'incomplete' : d.markedComplete ? 'complete' : 'auto'
}

/** User override for whether a day's nutrition is complete (feeds expenditure) or not. */
export function setCompletion(data: AppData, date: ISODate, choice: CompletionChoice, now = Date.now()): AppData {
  return upsertDay(data, date, { markedComplete: choice === 'complete', markedIncomplete: choice === 'incomplete' }, now)
}

/**
 * Edits the totals of a day that has no food-log entries (e.g. imported summary days or past
 * quick totals). Days with entries derive their totals from the log and must be edited there.
 */
export function setDayTotals(
  data: AppData,
  date: ISODate,
  totals: { calories: number | null; protein: number | null; fat: number | null; carbs: number | null },
  now = Date.now(),
): AppData {
  if (data.foodLogs.some((l) => l.date === date)) throw new Error('This day has entries – edit it in the food log')
  const kcal = totals.calories && totals.calories > 0 ? Math.round(totals.calories) : null
  return upsertDay(
    data,
    date,
    {
      calories: kcal,
      protein: kcal == null ? null : totals.protein,
      fat: kcal == null ? null : totals.fat,
      carbs: kcal == null ? null : totals.carbs,
      isPartial: isPartialDay(kcal),
    },
    now,
  )
}

/** Removes all nutrition of a day (entries and totals); weight and steps stay. */
export function clearNutrition(data: AppData, date: ISODate, now = Date.now()): AppData {
  const ids = data.foodLogs.filter((l) => l.date === date).map((l) => l.id)
  const next = ids.length ? deleteLogs(data, ids, now) : data
  const day = next.days[date] ?? emptyDay(date)
  return {
    ...next,
    days: {
      ...next.days,
      [date]: { ...day, calories: null, protein: null, fat: null, carbs: null, isPartial: false, markedComplete: false, markedIncomplete: false },
    },
    updatedAt: now,
  }
}
