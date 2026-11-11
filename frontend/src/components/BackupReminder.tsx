import { backupReminder, snoozeUntil } from '../lib/backup'
import { todayISO } from '../lib/dates'
import { exportBackupFile } from '../store/backup'
import { useStore } from '../store/useStore'
import { IconUpload } from './icons'
import { t, tn } from '../i18n'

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
    <section className={`rounded-card bg-surface p-4 ${className}`} aria-label={t('Backup reminder')}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2">
          <IconUpload width={20} height={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-body font-semibold">
            {r.daysSince == null
              ? t('Back up your data')
              : r.daysSince === 0
                ? t('Last backup today')
                : tn(r.daysSince, 'Last backup {n} day ago', 'Last backup {n} days ago')}
          </div>
          <p className="text-label text-muted">{t('Your data lives only in this browser. Save a copy to Drive, mail or Files.')}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn" onClick={() => updateSettings({ backupReminderSnoozedUntil: snoozeUntil(Date.now()) })}>
          {t('Later')}
        </button>
        <button className="btn btn-primary" onClick={() => void exportBackupFile()}>
          {t('Back up now')}
        </button>
      </div>
    </section>
  )
}
