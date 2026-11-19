import { useState, type DragEvent } from 'react'
import { IconUpload } from '../../components/icons'
import { previewMerge, type MergePreview } from '../../lib/importMerge'
import type { ImportedDataset } from '../../lib/types'
import { undoable } from '../../store/undo'
import { selectData, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { t, tn, type TKey } from '../../i18n'
import { ConfirmSheet } from '../../components/ConfirmSheet'
import { Notice } from '../../components/ui/Notice'
import { errorText } from '../../lib/format'
import { Section } from './shared'

/** Entry point for the OpenGym import sheet (components/drawer/OpenGymImportSheet). */
export function OpenGymImport() {
  return (
    <Section title={t('Import from OpenGym')} subtitle={t('Weigh-ins and workouts from an OpenGym backup. Weights you entered yourself are kept.')}>
      <button className="btn hit-44 w-full" onClick={() => useUI.getState().openSheet('opengym')}>
        <IconUpload />
        {t('Import from OpenGym')}
      </button>
    </Section>
  )
}

export function TrackerImport() {
  const parseTrackerFiles = useStore((s) => s.parseTrackerFiles)
  const [pending, setPending] = useState<{ ds: ImportedDataset; preview: MergePreview | null } | null>(null)
  const loadDevSeed = useStore((s) => s.loadDevSeed)
  const devSeedAvailable = useUI((s) => s.devSeedAvailable)
  const [drag, setDrag] = useState(false)
  const [reading, setReading] = useState<{ i: number; n: number } | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ask, setAsk] = useState<'replace' | 'seed' | null>(null)
  const busy = reading != null

  /** Read first and show what would happen ([IM-02]); nothing is written before a button is pressed. */
  async function handle(files: File[]) {
    const relevant = files.filter((f) => /\.(xlsx|xls|csv)$/i.test(f.name))
    setResult(null)
    setError(null)
    if (!relevant.length) return setError(t('Please choose .xlsx or .csv export files.'))
    try {
      // Progress per file ([IM-04]): read each one, then parse them together (they belong to one export).
      for (let i = 0; i < relevant.length; i++) {
        setReading({ i: i + 1, n: relevant.length })
        await relevant[i].arrayBuffer()
      }
      const ds = await parseTrackerFiles(relevant)
      const data = selectData(useStore.getState())
      const hasData = data.initialized && (data.foodLogs.length > 0 || Object.keys(data.days).length > 0)
      setPending({ ds, preview: hasData ? previewMerge(data, ds) : null })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setReading(null)
    }
  }

  function apply(ds: ImportedDataset, mode: 'merge' | 'replace') {
    const { meta } = ds
    undoable(mode === 'merge' ? t('Imported data merged') : t('Import complete'), () => {
      if (mode === 'merge') useStore.getState().mergeDataset(ds)
      else useStore.getState().importDataset(ds, 'file-import')
    })
    setPending(null)
    setResult(
      t('{days}, {entries} and {foods} imported.', {
        days: tn(meta.dayCount, '{n} day', '{n} days'),
        entries: tn(meta.foodLogCount, '{n} entry', '{n} entries'),
        foods: tn(meta.foodCount, '{n} food', '{n} foods'),
      }),
    )
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    void handle([...e.dataTransfer.files])
  }

  const recognised: [TKey, TKey][] = [
    ['Weight and day values', 'Scale weight, body fat, steps and daily totals by date.'],
    ['Food entries', 'Each logged food with date, time, amount and nutrients.'],
    ['Food catalog', 'Your foods with nutrients per 100 g and their units.'],
  ]

  return (
    <Section
      title={t('Import from another app')}
      subtitle={t('CSV exports of common tracking apps and compatible spreadsheets. Files are read on this device only.')}
    >
      {/* What the importer understands, before any file is chosen ([IM-01]). */}
      <h3 className="mb-1 text-body font-semibold">{t('What is recognised')}</h3>
      <ul className="mb-3 space-y-1.5">
        {recognised.map(([title, text]) => (
          <li key={title} className="text-label">
            <span className="font-medium">{t(title)}</span> <span className="text-muted">{t(text)}</span>
          </li>
        ))}
      </ul>
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-control border-2 border-dashed p-6 text-center text-body focus-within:outline-2 focus-within:outline-focus ${drag ? 'border-focus text-accent' : 'border-line text-muted'} ${busy ? 'pointer-events-none opacity-50' : ''}`}
      >
        <IconUpload />
        {t('Drop files here or tap to choose')}
        <input
          type="file"
          multiple
          accept=".xlsx,.xls,.csv"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = [...(e.target.files ?? [])]
            e.target.value = ''
            void handle(f)
          }}
        />
      </label>
      {reading && (
        <p role="status" className="mt-2 text-label text-muted">
          {t('Reading file {i} of {n} …', { i: reading.i, n: reading.n })}
        </p>
      )}
      {pending && (
        <div className="mt-3 space-y-3 rounded-control bg-surface-2 p-3 text-body" role="group" aria-label={t('Import preview')}>
          <div className="font-medium">
            {[
              tn(pending.preview?.importedDays ?? pending.ds.meta.dayCount, '{n} day', '{n} days'),
              tn(pending.preview?.importedEntries ?? pending.ds.meta.foodLogCount, '{n} entry', '{n} entries'),
              tn(pending.preview?.newFoods ?? pending.ds.meta.foodCount, '{n} new food', '{n} new foods'),
            ].join(' · ')}
            <span className="block text-label font-normal text-muted">
              {pending.ds.meta.startDate} – {pending.ds.meta.endDate}
            </span>
          </div>
          {pending.ds.meta.cutoffDate && (
            <p className="text-label text-muted">{t('Isolated early rows before {date} are left out.', { date: pending.ds.meta.cutoffDate })}</p>
          )}
          {pending.preview && (
            <p className="text-label text-muted">
              {t(
                "Merge keeps your data: {overlap} overlapping days take the export's values where it has them, {replaced} of your entries on those dates are replaced by the export, {kept} other entries stay.",
                {
                  overlap: pending.preview.overlapDays,
                  replaced: pending.preview.replacedEntries,
                  kept: pending.preview.keptEntries,
                },
              )}
            </p>
          )}
          <button className="btn btn-primary w-full" onClick={() => apply(pending.ds, pending.preview ? 'merge' : 'replace')}>
            {pending.preview ? t('Merge') : t('Import')}
          </button>
          <div className={`grid gap-2 ${pending.preview ? 'grid-cols-2' : ''}`}>
            <button className="btn" onClick={() => setPending(null)}>
              {t('Cancel')}
            </button>
            {pending.preview && (
              <button className="btn" onClick={() => setAsk('replace')}>
                {t('Replace everything')}
              </button>
            )}
          </div>
        </div>
      )}
      {result && (
        <Notice className="mt-3">
          <p>{result}</p>
          <button
            className="btn mt-2"
            onClick={() => {
              const ui = useUI.getState()
              ui.set({ morePage: null })
              ui.setView('foodlog')
            }}
          >
            {t('Open journal')}
          </button>
        </Notice>
      )}
      {error && (
        <Notice className="mt-3">
          <p>{t('That file could not be read. Check that it is an export from this app or a supported spreadsheet.')}</p>
          <details className="mt-1 text-label text-muted">
            <summary className="flex min-h-11 cursor-pointer items-center">{t('Details')}</summary>
            {error}
          </details>
        </Notice>
      )}
      {devSeedAvailable && (
        <button className="btn mt-3 w-full" disabled={busy} onClick={() => setAsk('seed')}>
          {t('Load local dev seed (development only)')}
        </button>
      )}
      <ConfirmSheet
        open={ask === 'replace'}
        title={t('Replace everything?')}
        text={t('Daily data, food logs and the catalog are replaced by the export. Goals and settings are kept.')}
        confirmLabel={t('Replace everything')}
        cancelLabel={t('Cancel')}
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null)
          if (pending) apply(pending.ds, 'replace')
        }}
      />
      <ConfirmSheet
        open={ask === 'seed'}
        title={t('Load the local dev seed?')}
        text={t('Daily data, food logs and catalog will be replaced.')}
        confirmLabel={t('Load dev seed')}
        cancelLabel={t('Cancel')}
        onCancel={() => setAsk(null)}
        onConfirm={async () => {
          setAsk(null)
          setReading({ i: 1, n: 1 })
          // Undo like every other replacing action: a restore point first, "Undo" in the message afterwards.
          const undo = useStore.getState().checkpoint()
          try {
            const meta = await loadDevSeed()
            useUI.getState().showToast(t('Dev seed loaded'), { label: t('Undo'), run: undo })
            setResult(
              t('Dev seed loaded: {days} days, {logs} food logs, {foods} foods.', { days: meta.dayCount, logs: meta.foodLogCount, foods: meta.foodCount }),
            )
          } catch (e) {
            setError(errorText(e))
          } finally {
            setReading(null)
          }
        }}
      />
    </Section>
  )
}
