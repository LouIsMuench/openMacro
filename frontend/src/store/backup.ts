import type { Settings } from '../lib/appState'
import { backupFileName } from '../lib/backup'
import { todayISO } from '../lib/dates'
import { shareFile } from '../platform'
import { reportError } from './errorLog'
import { useStore } from './useStore'
import { useUI } from './useUI'
import { t } from '../i18n'

/**
 * The buttons' path for the two backup actions: a failure says so instead of ending as a silent rejection
 * (the error log only sees uncaught ones, and `void` hides the rest).
 */
export const runBackup = (job: Promise<unknown>) => void job.catch((e) => reportError(e, t('Backup failed')))

/** The content of a backup file: the full data as JSON, device-local settings stripped. */
export const backupJson = () => JSON.stringify(useStore.getState().exportBackup())

/** Remembers a finished backup for the backup reminder (device-local); `extra` is set in the same change. */
export function markBackedUp(now = Date.now(), extra: Partial<Settings> = {}) {
  useStore.getState().updateSettings({ ...extra, lastBackupAt: now, backupReminderSnoozedUntil: undefined })
}

/**
 * Exports a full JSON backup. In the Android app and on phones the share sheet opens, so the file can go
 * straight to Drive, mail or Files; elsewhere it downloads. Remembers the time (device-local) for the
 * backup reminder.
 */
export async function exportBackupFile(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const result = await shareFile(backupFileName(todayISO()), backupJson())
  if (result === 'cancelled') return result
  markBackedUp()
  useUI.getState().showToast(result === 'shared' ? t('Backup shared') : t('Backup downloaded'))
  return result
}

/** Saves a full JSON backup on this device (no share sheet); see platform/saveFileLocally for where it goes. */
export async function saveBackupLocally(): Promise<string> {
  const { saveFileLocally } = await import('../platform/localFiles')
  const where = await saveFileLocally(backupFileName(todayISO()), backupJson())
  markBackedUp()
  useUI.getState().showToast(t('Saved: {path}', { path: where }))
  return where
}
