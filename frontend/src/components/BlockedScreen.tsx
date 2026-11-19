import { useState } from 'react'
import { t } from '../i18n'
import { storedForExport } from '../lib/storedExport'
import { shareFile } from '../platform'
import { idbStorage, STORAGE_KEY } from '../store/storage'
import type { StorageBlocked } from '../store/useStore'
import { Notice } from './ui/Notice'

/**
 * Shown instead of the app (no onboarding, import, restore or sync) while the stored data cannot be used
 * (store/useStore `storageBlocked`). Nothing here writes: "Try again" reloads, the export reads the stored value
 * as it is, without the sync token and server URL (lib/storedExport).
 */
export function BlockedScreen({ reason }: { reason: StorageBlocked }) {
  const [exportFailed, setExportFailed] = useState(false)
  const exportStored = async () => {
    try {
      const raw = await idbStorage.getItem(STORAGE_KEY)
      if (raw == null) throw new Error('Nothing stored')
      await shareFile(`openmacro-stored-data-${new Date().toISOString().slice(0, 10)}.json`, storedForExport(raw))
      setExportFailed(false)
    } catch (e) {
      console.error('Exporting the stored data failed', e)
      setExportFailed(true)
    }
  }
  return (
    <main className="pt-safe pb-safe mx-auto max-w-xl space-y-4 px-4 py-6" data-testid="storage-blocked">
      <h1 className="text-title font-semibold">openMacro</h1>
      <Notice>
        {reason === 'newer-version'
          ? t('Your data is from a newer version of openMacro. Please update the app – nothing has been changed.')
          : reason === 'read-failed'
            ? t('Your saved data could not be read. Nothing has been changed – please try again.')
            : t('Your saved data could not be secured, so the app does not start to avoid losing anything.')}
      </Notice>
      <div className="grid gap-2">
        <button type="button" className="btn btn-primary min-h-11" onClick={() => window.location.reload()}>
          {t('Try again')}
        </button>
        <button type="button" className="btn min-h-11" onClick={() => void exportStored()}>
          {t('Export stored data')}
        </button>
      </div>
      {exportFailed && <p className="text-body text-muted">{t('The stored data could not be read.')}</p>}
    </main>
  )
}
