import { addDays, daysBetween, weekdayIndex } from './dates'
import { nextCheckInDue } from './insights'
import type { ISODate } from './types'
import { t } from '../i18n'

/**
 * Reminders (Android app only – a browser PWA can't fire reliable notifications without a push server).
 * Pure part: which notifications to schedule for the user's choices. `store/reminders.ts` hands the result
 * to @capacitor/local-notifications.
 */

export interface ReminderSettings {
  /** "HH:MM", or null = off. */
  weighIn: string | null
  log: string | null
  /** Morning of the check-in day. */
  checkIn: string | null
}

export const DEFAULT_REMINDERS: ReminderSettings = { weighIn: null, log: null, checkIn: null }
export const SUGGESTED_TIMES = { weighIn: '07:30', log: '20:30', checkIn: '09:00' } as const

/** Stable notification ids, so rescheduling replaces instead of duplicating. */
export const REMINDER_IDS = { weighIn: 101, log: 102, checkIn: 103 } as const

export interface PlannedReminder {
  id: number
  title: string
  body: string
  hour: number
  minute: number
  /** Weekly on this weekday (1 = Sunday … 7 = Saturday, as the plugin expects); absent = daily. */
  weekday?: number
}

const parseTime = (t: string | null): { hour: number; minute: number } | null => {
  const m = t?.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  const hour = Number(m[1]),
    minute = Number(m[2])
  return hour < 24 && minute < 60 ? { hour, minute } : null
}

/** Weekday (plugin numbering, 1 = Sunday) of an ISO date. */
export const pluginWeekday = (date: ISODate): number => ((weekdayIndex(date) + 1) % 7) + 1

/**
 * Date of the next weekly check-in on or after `today`: every 7 days from `lastCheckIn`, or – with a check-in
 * weekday (0 = Monday) – on that weekday (`nextCheckInDue`); overdue, the next such weekday from today on.
 */
export function nextCheckInDate(lastCheckIn: ISODate | null | undefined, today: ISODate, weekday?: number | null): ISODate {
  if (weekday != null) {
    const due = lastCheckIn ? nextCheckInDue(lastCheckIn, weekday) : today
    return due >= today ? due : addDays(today, (weekday - weekdayIndex(today) + 7) % 7)
  }
  if (!lastCheckIn) return today
  const since = daysBetween(lastCheckIn, today)
  return since <= 7 ? addDays(lastCheckIn, 7) : addDays(today, (7 - (since % 7)) % 7)
}

export function planReminders(r: ReminderSettings, checkInDay: ISODate): PlannedReminder[] {
  const out: PlannedReminder[] = []
  const w = parseTime(r.weighIn)
  if (w)
    out.push({
      id: REMINDER_IDS.weighIn,
      title: t('Morning weigh-in'),
      body: t('Step on the scale before breakfast – it keeps your trend weight accurate.'),
      ...w,
    })
  const l = parseTime(r.log)
  if (l)
    out.push({
      id: REMINDER_IDS.log,
      title: t('Log your day'),
      body: t('Anything left to log today? Complete days make your expenditure more accurate.'),
      ...l,
    })
  const c = parseTime(r.checkIn)
  if (c)
    out.push({
      id: REMINDER_IDS.checkIn,
      title: t('Weekly check-in'),
      body: t('Your check-in is due – see your updated targets.'),
      ...c,
      weekday: pluginWeekday(checkInDay),
    })
  return out
}
