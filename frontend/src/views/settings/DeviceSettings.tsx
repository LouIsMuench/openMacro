import { set } from 'idb-keyval'
import { useState } from 'react'
import { type ErrorEntry, formatErrorLog, MAX_ERRORS } from '../../lib/errorLog'
import { clearAiKey } from '../../platform/secrets'
import { saveBackupLocally } from '../../store/backup'
import { useStore } from '../../store/useStore'
import { clearErrorLog, ERROR_LOG_KEY, reportError, useErrorLog } from '../../store/errorLog'
import { useUI } from '../../store/useUI'
import { locale, t } from '../../i18n'
import { ConfirmSheet } from '../../components/ConfirmSheet'
import { Section } from './shared'

export function DeviceSettings() {
  const reset = useStore((s) => s.reset)
  const source = useStore((s) => s.source)
  const counts = {
    days: useStore((s) => Object.keys(s.days).length),
    logs: useStore((s) => s.foodLogs.length),
    foods: useStore((s) => s.foods.length),
  }
  const persisted = useUI((s) => s.storagePersisted)
  const [ask, setAsk] = useState<false | 'backup' | 'noBackup'>(false)

  // "Everything on this device" includes what lives outside the app state: the AI key and the error log.
  // allSettled: a failing store must not stop the reset itself.
  const wipe = async () => {
    await Promise.allSettled([clearAiKey(), clearErrorLog()])
    reset()
  }

  return (
    <Section title={t('Device & Data')}>
      <p className="text-label text-muted">
        {t('{days} days · {logs} food logs · {foods} foods · Source: {source}', {
          days: counts.days,
          logs: counts.logs,
          foods: counts.foods,
          source: source ?? '–',
        })}
        <br />
        {t('Persistent storage:')}{' '}
        {persisted == null ? t('unknown') : persisted ? t('granted') : t('not granted (the browser may evict data when space runs low – backup recommended)')}
      </p>
      <button className="btn mt-3 w-full" onClick={() => setAsk('backup')}>
        {t('Reset all data')}
      </button>
      <ConfirmSheet
        open={ask === 'backup'}
        title={t('Delete all local data?')}
        text={t('A backup file is saved first. This cannot be undone inside the app.')}
        confirmLabel={t('Delete everything on this device')}
        cancelLabel={t('Cancel')}
        onCancel={() => setAsk(false)}
        onConfirm={async () => {
          // The backup is the only way back, so a failed one stops the deletion and asks again.
          try {
            await saveBackupLocally()
          } catch (err) {
            reportError(err, t('Backup failed'))
            setAsk('noBackup')
            return
          }
          setAsk(false)
          await wipe()
        }}
      />
      <ConfirmSheet
        open={ask === 'noBackup'}
        title={t('Delete without a backup?')}
        text={t('The backup file could not be saved. Nothing has been deleted yet – your data on this device would be gone for good.')}
        confirmLabel={t('Delete anyway')}
        cancelLabel={t('Keep the data')}
        safe="cancel"
        onCancel={() => setAsk(false)}
        onConfirm={async () => {
          setAsk(false)
          await wipe()
        }}
      />
    </Section>
  )
}

/** "Undo" after clearing: the log lives outside the app state (own IndexedDB key), so it is put back here. */
function restoreErrorLog(entries: ErrorEntry[]) {
  // Errors recorded after "Clear" stay, after the restored ones (as loadErrorLog merges).
  const merged = [...entries, ...useErrorLog.getState().entries].slice(-MAX_ERRORS)
  useErrorLog.setState({ entries: merged })
  void set(ERROR_LOG_KEY, merged).catch(() => {})
}

/** Local error log: last uncaught errors on this device, for bug reports. Nothing is sent anywhere. */
export function ErrorLogSettings() {
  const entries = useErrorLog((s) => s.entries)
  const { showToast } = useUI.getState()
  return (
    <Section title={t('Error log')} subtitle={t('The last errors on this device. Stays here – nothing is sent anywhere.')}>
      {entries.length === 0 ? (
        <p className="text-label text-muted">{t('No errors recorded.')}</p>
      ) : (
        <>
          <ul className="max-h-60 space-y-2 overflow-y-auto">
            {[...entries].reverse().map((e) => (
              <li key={`${e.at}-${e.message}`} className="rounded-control bg-surface-2 p-2 text-label">
                <div className="text-muted">
                  {new Date(e.at).toLocaleString(locale())} · {e.kind}
                  {e.count > 1 ? ` ×${e.count}` : ''}
                </div>
                <div className="break-words font-mono">{e.message}</div>
              </li>
            ))}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              className="btn"
              onClick={async () => {
                const text = formatErrorLog(entries, { now: Date.now(), userAgent: navigator.userAgent })
                try {
                  await navigator.clipboard.writeText(text)
                  showToast(t('Error log copied'))
                } catch {
                  showToast(t('Copy failed'))
                }
              }}
            >
              {t('Copy')}
            </button>
            <button
              className="btn"
              onClick={() => {
                const cleared = clearErrorLog()
                showToast(t('Error log cleared'), { label: t('Undo'), run: () => void cleared.then(() => restoreErrorLog(entries)) })
              }}
            >
              {t('Clear')}
            </button>
          </div>
        </>
      )}
    </Section>
  )
}
