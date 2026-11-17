import { useEffect, useState } from 'react'
import { IconInfo } from '../../components/icons'
import { chooseBackupFolder, disableAutoBackup, isAutoBackupSupported, runAutoBackup } from '../../store/autoBackup'
import { isNative, NATIVE_BACKUP_DIR } from '../../platform'
import { listLocalBackups, readLocalBackup, saveFileLocally } from '../../platform/localFiles'
import { todayISO } from '../../lib/dates'
import { exportBackupFile, saveBackupLocally } from '../../store/backup'
import { undoable } from '../../store/undo'
import { useSeries } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { locale, t } from '../../i18n'
import { daysCsv, foodLogCsv } from '../../lib/csvExport'
import { ConfirmSheet } from '../../components/ConfirmSheet'
import { Section } from './shared'

/** Weekly backups into a folder of your choice — desktop Chrome/Edge only (File System Access API). */
function AutoBackupSettings() {
  const folder = useStore((s) => s.settings.autoBackupFolder)
  const lastAt = useStore((s) => s.settings.autoBackupLastAt)
  const status = useUI((s) => s.autoBackupStatus)
  const { showToast } = useUI.getState()
  const report = (r: string) =>
    showToast(
      r === 'written'
        ? t('Backup written to the folder')
        : r === 'needs-permission'
          ? t('Folder access not granted')
          : r === 'error'
            ? t('Backup to folder failed')
            : t('Done'),
    )
  if (!isAutoBackupSupported()) {
    return (
      <p className="mt-3 text-label text-muted">
        {t('Automatic backups to a folder need a desktop browser (Chrome or Edge). On phones, use Export – the reminder tells you when it is time.')}
      </p>
    )
  }
  return (
    <div className="mt-3 rounded-control bg-surface-2 p-3">
      <div className="text-body font-medium">{t('Automatic backup')}</div>
      {folder ? (
        <>
          <p className="text-label text-muted">
            {t('Weekly into “{folder}” (newest 8 are kept)', { folder })}
            {lastAt ? ` · ${t('last {date}', { date: new Date(lastAt).toLocaleDateString(locale()) })}` : ''}
          </p>
          {status === 'needs-permission' && <p className="mt-1 text-label">{t('The browser needs your permission again to write into the folder.')}</p>}
          {status === 'error' && <p className="mt-1 text-label">{t('The last automatic backup failed. Choose the folder again.')}</p>}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn !py-1.5 text-body" onClick={async () => report(await runAutoBackup({ interactive: true, force: true }))}>
              {status === 'needs-permission' ? t('Allow access') : t('Back up now')}
            </button>
            <button className="btn !py-1.5 text-body" onClick={() => void disableAutoBackup()}>
              {t('Turn off')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-label text-muted">
            {isNative()
              ? t(
                  'openMacro saves a backup every week to Documents/openMacro on this phone – it stays there even if the app is uninstalled. On older Android versions, other apps can read this folder.',
                )
              : t('Pick a folder (e.g. one synced by Google Drive or OneDrive) and openMacro saves a backup there every week.')}
          </p>
          <button
            className="btn mt-2 w-full !py-1.5 text-body"
            onClick={async () => {
              const r = await chooseBackupFolder()
              if (r !== 'cancelled') report(r)
            }}
          >
            {isNative() ? t('Turn on') : t('Choose folder')}
          </button>
        </>
      )}
    </div>
  )
}

/** Android app: backups in Documents/openMacro (saved by hand or automatically), newest first — tap to restore. */
function LocalBackupList({ onPick, onError }: { onPick(data: unknown): void; onError(msg: string): void }) {
  const lastBackupAt = useStore((s) => s.settings.lastBackupAt)
  const [files, setFiles] = useState<{ name: string; mtime: number }[]>([])
  const [all, setAll] = useState(false)
  useEffect(() => {
    // Re-read after a new backup was saved.
    void lastBackupAt
    void listLocalBackups().then(setFiles)
  }, [lastBackupAt])
  if (!files.length) return null
  const shown = all ? files : files.slice(0, 3)
  return (
    <div className="mt-3 rounded-control bg-surface-2 p-3 text-body">
      <p className="mb-2 text-label text-muted">{t('On this device (Documents/{dir})', { dir: NATIVE_BACKUP_DIR })}</p>
      <ul className="divide-y divide-line">
        {shown.map((f) => (
          <li key={f.name}>
            <button
              className="flex w-full items-center justify-between gap-2 py-2 text-left"
              onClick={async () => {
                try {
                  onPick(JSON.parse(await readLocalBackup(f.name)))
                } catch (err) {
                  onError(err instanceof Error ? err.message : String(err))
                }
              }}
            >
              <span className="min-w-0 truncate">{f.name}</span>
              <span className="shrink-0 text-label text-accent">{t('Restore')}</span>
            </button>
          </li>
        ))}
      </ul>
      {files.length > 3 && (
        <button className="mt-1 text-label text-muted" onClick={() => setAll((a) => !a)}>
          {all ? t('Show fewer') : t('Show all ({n})', { n: files.length })}
        </button>
      )}
    </div>
  )
}

export function Backup() {
  const lastBackupAt = useStore((s) => s.settings.lastBackupAt)
  const [pending, setPending] = useState<unknown>(null)
  const [ask, setAsk] = useState(false)
  const hasData = useStore((s) => s.initialized && (s.foodLogs.length > 0 || Object.keys(s.days).length > 0))
  // What the chosen backup holds ([IM-02]): read from the file as it is, without applying anything.
  const info = (() => {
    const b = pending as { updatedAt?: number; days?: Record<string, unknown>; foodLogs?: unknown[] } | null
    if (!b || typeof b !== 'object') return null
    return {
      date: b.updatedAt ? new Date(b.updatedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '–',
      days: b.days && typeof b.days === 'object' ? Object.keys(b.days).length : 0,
      entries: Array.isArray(b.foodLogs) ? b.foodLogs.length : 0,
    }
  })()
  const restore = (mode: 'merge' | 'replace') => {
    try {
      undoable(mode === 'merge' ? t('Backup merged') : t('Backup restored'), () =>
        mode === 'merge' ? useStore.getState().mergeBackup(pending) : useStore.getState().restoreBackup(pending),
      )
      setPending(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <Section title={t('JSON Backup')} subtitle={t('Full backup of all data. Sync URL and token are not exported.')}>
        <button className="btn btn-primary mb-2 w-full" onClick={() => void saveBackupLocally()}>
          {t('Save on this device')}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={() => void exportBackupFile()}>
            {t('Share…')}
          </button>
          <label className="btn cursor-pointer">
            {t('Restore from file')}
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  setPending(JSON.parse(await file.text()))
                  setError(null)
                } catch (err) {
                  setError(err instanceof Error ? err.message : String(err))
                }
              }}
            />
          </label>
        </div>
        <LocalBackupList
          onPick={(data) => {
            setPending(data)
            setError(null)
          }}
          onError={setError}
        />
        <AutoBackupSettings />
        <p className="mt-2 text-label text-muted">
          {lastBackupAt
            ? t('Last backup from this device: {date}', { date: new Date(lastBackupAt).toLocaleString(locale()) })
            : t('No backup from this device yet.')}
        </p>
        {pending != null && (
          <div className="mt-3 space-y-2 rounded-control bg-surface-2 p-3 text-body" role="group" aria-label={t('Restore backup')}>
            {info && <p className="font-medium">{t('Backup from {date}: {days} days, {entries} entries.', info)}</p>}
            <p className="text-label text-muted">
              {t(
                'Merge keeps everything from this device and the backup (the newer one wins where both changed the same item). Replace makes this device exactly like the backup.',
              )}
            </p>
            <button className="btn btn-primary w-full" onClick={() => (hasData ? setAsk(true) : restore('replace'))}>
              {t('Restore')}
            </button>
            <div className={`grid gap-2 ${hasData ? 'grid-cols-2' : ''}`}>
              <button className="btn" onClick={() => setPending(null)}>
                {t('Cancel')}
              </button>
              {hasData && (
                <button className="btn" onClick={() => restore('merge')}>
                  {t('Merge with this device')}
                </button>
              )}
            </div>
            <ConfirmSheet
              open={ask}
              title={t('Restore this backup?')}
              text={t('This device becomes exactly like the backup. You can undo it right afterwards.')}
              confirmLabel={t('Restore')}
              cancelLabel={t('Cancel')}
              onCancel={() => setAsk(false)}
              onConfirm={() => {
                setAsk(false)
                restore('replace')
              }}
            />
          </div>
        )}
        {error && (
          <p className="mt-2 flex items-start gap-1.5 text-label">
            <IconInfo width={16} height={16} className="mt-px shrink-0" />
            {error}
          </p>
        )}
      </Section>
      <CsvExportSection />
    </>
  )
}

/** CSV for spreadsheets and other apps: daily values (incl. trend and expenditure) and all food entries. */
function CsvExportSection() {
  const series = useSeries()
  const foodLogs = useStore((s) => s.foodLogs)
  const { showToast } = useUI.getState()
  const save = async (name: string, contents: string) => {
    const where = await saveFileLocally(name, contents, 'text/csv')
    if (where != null) showToast(t('Saved: {path}', { path: where }))
  }
  return (
    <Section title={t('CSV export')} subtitle={t('For spreadsheets and other apps. Dates as YYYY-MM-DD, decimal point.')}>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn" onClick={() => void save(`openmacro-days-${todayISO()}.csv`, daysCsv(series))}>
          {t('Daily values')}
        </button>
        <button className="btn" onClick={() => void save(`openmacro-food-log-${todayISO()}.csv`, foodLogCsv(foodLogs))}>
          {t('Food entries')}
        </button>
      </div>
    </Section>
  )
}
