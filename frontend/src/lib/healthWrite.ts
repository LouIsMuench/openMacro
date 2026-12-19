import { addDays } from './dates'
import type { DayLog, ISODate } from './types'

/**
 * Writing nutrition to Health Connect (Phase 4.5): one record per day with the day's totals. Pure part —
 * which days to write (new or changed) and which to delete (written before, now empty), compared with a
 * device-local memo of what was last written. Only the last `WINDOW_DAYS` days are kept in sync.
 */
export const WINDOW_DAYS = 30

export interface DayTotals {
  kcal: number
  protein: number
  fat: number
  carbs: number
}
/** Date → fingerprint of the totals last written from this device. */
export type WrittenMemo = Record<ISODate, string>

const fingerprint = (t: DayTotals) => [t.kcal, t.protein, t.fat, t.carbs].map((v) => Math.round(v * 10) / 10).join('|')

export function nutritionTotals(day: DayLog | undefined): DayTotals | null {
  if (!day || !(day.calories != null && day.calories > 0)) return null
  // Energy that came from the health store itself is never written back: with both directions on, each sync would
  // otherwise read its own record again and add it on top.
  if (day.sources?.calories) return null
  return { kcal: day.calories, protein: day.protein ?? 0, fat: day.fat ?? 0, carbs: day.carbs ?? 0 }
}

export interface WritePlan {
  write: (DayTotals & { date: ISODate })[]
  remove: ISODate[]
  /** Memo after the plan has been applied. */
  memo: WrittenMemo
}

export function planNutritionWrite(days: Record<ISODate, DayLog>, memo: WrittenMemo, today: ISODate, windowDays = WINDOW_DAYS): WritePlan {
  const from = addDays(today, -(windowDays - 1))
  const write: WritePlan['write'] = []
  const remove: ISODate[] = []
  const next: WrittenMemo = {}
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const totals = nutritionTotals(days[d])
    if (totals) {
      const fp = fingerprint(totals)
      if (memo[d] !== fp) write.push({ date: d, ...totals })
      next[d] = fp
    } else if (memo[d] != null) {
      remove.push(d)
    }
  }
  return { write, remove, memo: next }
}
