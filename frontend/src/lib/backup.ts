import type { AppData } from './appState'
import { daysBetween } from './dates'
import type { ISODate } from './types'

/** Remind after this many days without a backup (data lives only in this browser). */
export const BACKUP_INTERVAL_DAYS = 14
/** "Later" hides the reminder for this long. */
export const SNOOZE_DAYS = 3
const DAY = 86_400_000

export interface BackupReminder {
  due: boolean
  daysSince: number | null
}

/**
 * Whether to nudge for a backup. Never with server sync (the server holds a copy) or before there is data
 * worth saving; right away after an import; otherwise every two weeks. "Later" snoozes for three days.
 */
export function backupReminder(data: Pick<AppData, 'initialized' | 'source' | 'startDate' | 'settings'>, now: number, today: ISODate): BackupReminder {
  const { syncMode, lastBackupAt, backupReminderSnoozedUntil } = data.settings
  const daysSince = lastBackupAt ? Math.floor((now - lastBackupAt) / DAY) : null
  if (!data.initialized || syncMode === 'server') return { due: false, daysSince }
  if (backupReminderSnoozedUntil && backupReminderSnoozedUntil > now) return { due: false, daysSince }
  if (daysSince != null) return { due: daysSince >= BACKUP_INTERVAL_DAYS, daysSince }
  const imported = data.source === 'TrackerApp-import' || data.source === 'dev-seed'
  const tracked = data.startDate ? daysBetween(data.startDate, today) : 0
  return { due: imported || tracked >= 3, daysSince }
}

export const snoozeUntil = (now: number) => now + SNOOZE_DAYS * DAY
export const backupFileName = (today: ISODate) => `openmacro-backup-${today}.json`
