import { hasValidCalories } from './cleaning'
import { addDays, daysBetween } from './dates'
import type { UsualMeal } from './suggestions'
import type { DayLog, ISODate } from './types'

/** The last weigh-in before `date`, looking back at most `maxDays` days. */
export function lastWeighIn(days: Record<ISODate, DayLog>, date: ISODate, maxDays: number): { date: ISODate; kg: number } | null {
  for (let i = 1; i <= maxDays; i++) {
    const d = addDays(date, -i)
    const kg = days[d]?.scaleWeight
    if (kg != null) return { date: d, kg }
  }
  return null
}

/** One line of the dashboard's "Up next". */
export type NextAction =
  | { kind: 'weigh'; last: { date: ISODate; kg: number } | null }
  | { kind: 'meal'; meal: UsualMeal }
  | { kind: 'checkin'; daysLeft: number; logged: number }
  | { kind: 'backup'; daysSince: number | null }

/**
 * What is worth doing next, at most 3, in this order: the usual meal now or within two hours, weigh in (only for
 * people who weigh in — at least once in the last 14 days — and not yet today), the weekly check-in (due, or counting
 * down with the days logged in the last 7), and a backup (when one is due and the app has been used for 7 days).
 */
export function nextActions({
  days,
  today,
  meal,
  checkInDaysLeft,
  backup = null,
  startDate = null,
}: {
  days: Record<ISODate, DayLog>
  today: ISODate
  meal: UsualMeal | null
  /** null without targets (no check-in yet to count towards). */
  checkInDaysLeft: number | null
  /** Result of `backupReminder` (lib/backup). */
  backup?: { due: boolean; daysSince: number | null } | null
  startDate?: ISODate | null
}): NextAction[] {
  const out: NextAction[] = []
  if (meal) out.push({ kind: 'meal', meal })
  if (days[today]?.scaleWeight == null) {
    const last = lastWeighIn(days, today, 14)
    if (last) out.push({ kind: 'weigh', last })
  }
  if (checkInDaysLeft != null) {
    let logged = 0
    for (let i = 0; i < 7; i++) {
      const d = days[addDays(today, -i)]
      if (d && hasValidCalories(d)) logged++
    }
    out.push({ kind: 'checkin', daysLeft: checkInDaysLeft, logged })
  }
  if (backup?.due && startDate && daysBetween(startDate, today) >= 7) out.push({ kind: 'backup', daysSince: backup.daysSince })
  return out.slice(0, 3)
}

/** Identity of an "Up next" line for hiding it: one per kind, the usual meal per hour. */
export const actionKey = (a: NextAction) => (a.kind === 'meal' ? `meal:${a.meal.hour}` : a.kind)

/** Lines the user ticked off / swiped away today (resets with the next day). */
export interface DismissedActions {
  date: ISODate
  keys: string[]
}

/** Actions without the ones dismissed today. */
export function visibleActions(actions: NextAction[], dismissed: DismissedActions | undefined, today: ISODate): NextAction[] {
  const keys = dismissed?.date === today ? dismissed.keys : []
  return actions.filter((a) => !keys.includes(actionKey(a)))
}

/** Adds keys to today's dismissed set (yesterday's are dropped). */
export function dismissActions(dismissed: DismissedActions | undefined, today: ISODate, keys: string[]): DismissedActions {
  const prev = dismissed?.date === today ? dismissed.keys : []
  return { date: today, keys: [...new Set([...prev, ...keys])] }
}
