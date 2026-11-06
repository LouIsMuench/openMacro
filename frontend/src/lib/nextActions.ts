import { hasValidCalories } from './cleaning'
import { addDays } from './dates'
import type { UsualMeal } from './suggestions'
import type { DayLog, ISODate } from './types'

/** One line of the dashboard's "Up next". */
export type NextAction =
  | { kind: 'weigh'; last: { date: ISODate; kg: number } | null }
  | { kind: 'meal'; meal: UsualMeal }
  | { kind: 'checkin'; daysLeft: number; logged: number }

/**
 * What is worth doing next, at most 3, in this order: weigh in (only for people who weigh in — at least once in
 * the last 14 days — and not yet today), the usual meal now or within two hours, and the weekly check-in
 * (due, or counting down with the days logged in the last 7).
 */
export function nextActions({
  days,
  today,
  meal,
  checkInDaysLeft,
}: {
  days: Record<ISODate, DayLog>
  today: ISODate
  meal: UsualMeal | null
  /** null without targets (no check-in yet to count towards). */
  checkInDaysLeft: number | null
}): NextAction[] {
  const out: NextAction[] = []
  if (days[today]?.scaleWeight == null) {
    let last: { date: ISODate; kg: number } | null = null
    for (let i = 1; i <= 14 && !last; i++) {
      const d = addDays(today, -i)
      const kg = days[d]?.scaleWeight
      if (kg != null) last = { date: d, kg }
    }
    if (last) out.push({ kind: 'weigh', last })
  }
  if (meal) out.push({ kind: 'meal', meal })
  if (checkInDaysLeft != null) {
    let logged = 0
    for (let i = 0; i < 7; i++) {
      const d = days[addDays(today, -i)]
      if (d && hasValidCalories(d)) logged++
    }
    out.push({ kind: 'checkin', daysLeft: checkInDaysLeft, logged })
  }
  return out.slice(0, 3)
}
