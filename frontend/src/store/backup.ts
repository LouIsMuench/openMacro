import { backupFileName } from '../lib/backup'
import { todayISO } from '../lib/dates'
import { shareFile } from '../platform'
import { useStore } from './useStore'
import { useUI } from './useUI'
import { t } from '../i18n'

/**
 * Exports a full JSON backup. In the Android app and on phones the share sheet opens, so the file can go
 * straight to Drive, mail or Files; elsewhere it downloads. Remembers the time (device-local) for the
 * backup reminder.
 */
export async function exportBackupFile(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { exportBackup, updateSettings } = useStore.getState()
  const result = await shareFile(backupFileName(todayISO()), JSON.stringify(exportBackup()))
  if (result === 'cancelled') return result
  updateSettings({ lastBackupAt: Date.now(), backupReminderSnoozedUntil: undefined })
  useUI.getState().showToast(result === 'shared' ? t('Backup shared') : t('Backup downloaded'))
  return result
}
