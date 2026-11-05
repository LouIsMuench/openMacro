import { backupReminder, snoozeUntil } from '../lib/backup'
import { todayISO } from '../lib/dates'
import { exportBackupFile } from '../store/backup'
import { useStore } from '../store/useStore'
import { IconUpload } from './icons'

/** Gentle nudge to export a backup — the data only lives in this browser. Hidden with server sync. */
export function BackupReminder({ className = '' }: { className?: string }) {
  // Separate selectors: an object literal selector would be a new value on every store read.
  const initialized = useStore((s) => s.initialized)
  const source = useStore((s) => s.source)
  const startDate = useStore((s) => s.startDate)
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const r = backupReminder({ initialized, source, startDate, settings }, Date.now(), todayISO())
  if (!r.due) return null
  return (
    <section className={`rounded-2xl bg-surface p-4 ${className}`} aria-label="Backup reminder">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"><IconUpload width={20} height={20} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{r.daysSince == null ? 'Back up your data' : `Last backup ${r.daysSince} days ago`}</div>
          <p className="text-sm text-muted">Your data lives only in this browser. Save a copy to Drive, mail or Files.</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn" onClick={() => updateSettings({ backupReminderSnoozedUntil: snoozeUntil(Date.now()) })}>Later</button>
        <button className="btn btn-primary" onClick={() => void exportBackupFile()}>Back up now</button>
      </div>
    </section>
  )
}
