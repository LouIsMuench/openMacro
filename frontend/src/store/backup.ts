import { backupFileName } from '../lib/backup'
import { todayISO } from '../lib/dates'
import { useStore } from './useStore'
import { useUI } from './useUI'

function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Exports a full JSON backup. On phones the share sheet opens, so the file can go straight to Drive,
 * mail or Files; elsewhere it downloads. Remembers the time (device-local) for the backup reminder.
 */
export async function exportBackupFile(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { exportBackup, updateSettings } = useStore.getState()
  const file = new File([JSON.stringify(exportBackup())], backupFileName(todayISO()), { type: 'application/json' })
  let result: 'shared' | 'downloaded' | 'cancelled' = 'downloaded'
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'openMacro backup' })
      result = 'shared'
    } else download(file)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    download(file)
  }
  updateSettings({ lastBackupAt: Date.now(), backupReminderSnoozedUntil: undefined })
  useUI.getState().showToast(result === 'shared' ? 'Backup shared' : 'Backup downloaded')
  return result
}
