import { useEffect, useState } from 'react'
import { t, tn, type TKey } from '../../i18n'
import { parseOpenGymExport, type OpenGymError, type OpenGymParsedData } from '../../lib/opengym'
import { mergeOpenGymDataset, type OpenGymMergeSummary } from '../../lib/opengymMerge'
import { undoable } from '../../store/undo'
import { selectData, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconUpload } from '../icons'
import { Sheet } from '../Sheet'
import { Notice } from '../ui/Notice'

const ERRORS: Record<OpenGymError, TKey> = {
  empty: 'The file is empty.',
  'invalid-json': 'This is not a valid JSON file.',
  zip: 'This is the backup with photos & videos (.zip). In openGym, choose “Export backup (JSON)” instead.',
  'not-opengym': 'No OpenGym data found in this file.',
  'no-data': 'The file has no weigh-ins or workouts.',
}

type Pending = { name: string; data: OpenGymParsedData; summary: OpenGymMergeSummary; skipped: number }

/**
 * Import from an OpenGym backup (More → Import Data): pick the .json, see what would change (dry run),
 * then merge. Your own weights are never replaced; "Undo" in the toast restores the data from before.
 * Closing (back button, swipe, Cancel) discards the preview.
 */
export function OpenGymImportSheet() {
  const open = useUI((s) => s.sheet === 'opengym')
  const close = () => useUI.getState().openSheet(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setPending(null)
      setError(null)
    }
  }, [open])

  async function read(file: File) {
    setBusy(true)
    setError(null)
    setPending(null)
    try {
      const result = parseOpenGymExport(await file.text())
      if (!result.ok) return setError(t(ERRORS[result.error]))
      const { summary } = mergeOpenGymDataset(selectData(useStore.getState()), result.value)
      const s = result.value.skipped
      setPending({ name: file.name, data: result.value, summary, skipped: s.invalidDate + s.invalidValue + s.unknownUnit })
    } catch (e) {
      setError(t('Error: {msg}', { msg: e instanceof Error ? e.message : String(e) }))
    } finally {
      setBusy(false)
    }
  }

  function merge() {
    if (!pending) return
    const { data, summary } = pending
    undoable(
      t('OpenGym data merged: {weights}, {workouts}', {
        weights: tn(summary.weightsAdded, '{n} weigh-in', '{n} weigh-ins'),
        workouts: tn(summary.workoutsAdded, '{n} workout', '{n} workouts'),
      }),
      () => useStore.getState().mergeOpenGym(data),
    )
    close()
  }

  const nothingNew = pending != null && pending.summary.weightsAdded + pending.summary.workoutDays === 0

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('Import from OpenGym')}
      size="auto"
      footer={
        <div className="grid grid-cols-2 gap-2 px-5 py-3">
          <button className="btn hit-44" onClick={close}>
            {t('Cancel')}
          </button>
          <button className="btn btn-primary hit-44" disabled={!pending || nothingNew} onClick={merge}>
            {t('Merge data')}
          </button>
        </div>
      }
    >
      <div className="space-y-3 p-5">
        <p className="text-label text-muted">{t('Weigh-ins and workouts from an OpenGym backup (.json). The file is read on this device only.')}</p>
        <label className={`btn hit-44 w-full cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <IconUpload />
          {busy ? t('Reading…') : pending ? t('Choose another file') : t('Choose OpenGym backup')}
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label={t('OpenGym backup file')}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void read(file)
            }}
          />
        </label>
        {error && (
          // Notice has no role of its own; the wrapper keeps the announcement.
          <div role="alert">
            <Notice>{error}</Notice>
          </div>
        )}
        {pending && (
          <div className="space-y-1 rounded-control bg-surface-2 p-3 text-body" role="group" aria-label={t('Import preview')}>
            <div className="truncate text-label text-muted">{pending.name}</div>
            <div className="font-medium">
              {t('Found {weights} and {workouts}.', {
                weights: tn(pending.data.weights.length, '{n} weigh-in', '{n} weigh-ins'),
                workouts: tn(pending.data.workouts.length, '{n} workout', '{n} workouts'),
              })}
            </div>
            {pending.summary.weightsSkipped > 0 && (
              <div>{tn(pending.summary.weightsSkipped, '{n} weight you entered yourself will be kept.', '{n} weights you entered yourself will be kept.')}</div>
            )}
            {nothingNew ? (
              <div className="text-muted">{t('Everything in this file is already here.')}</div>
            ) : (
              <div className="text-muted">
                {t('New or updated: {weights}, {workouts}.', {
                  weights: tn(pending.summary.weightsAdded, '{n} weigh-in', '{n} weigh-ins'),
                  workouts: tn(pending.summary.workoutsAdded, '{n} workout', '{n} workouts'),
                })}
              </div>
            )}
            {pending.skipped > 0 && (
              <div className="text-muted">
                {tn(pending.skipped, '{n} entry without a valid date or value is left out.', '{n} entries without a valid date or value are left out.')}
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
