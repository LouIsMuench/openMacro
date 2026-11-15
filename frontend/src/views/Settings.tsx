import { DAILY_WEIGHTS, type DailyWeight } from '../lib/weighIns'
import { useEffect, useState, type DragEvent, type ReactNode } from 'react'
import { IconInfo, IconUpload } from '../components/icons'
import { checkServer, isInsecureSyncUrl, type HealthResult } from '../lib/api'
import { DEFAULT_EXPENDITURE_PARAMS, type ExpenditureParams } from '../lib/expenditure'
import { formatErrorLog } from '../lib/errorLog'
import { fmtE, parseNum } from '../lib/format'
import { chooseBackupFolder, disableAutoBackup, isAutoBackupSupported, runAutoBackup } from '../store/autoBackup'
import { previewMerge, type MergePreview } from '../lib/importMerge'
import type { ImportedDataset } from '../lib/types'
import { isNative, NATIVE_BACKUP_DIR } from '../platform'
import { listLocalBackups, readLocalBackup, saveFileLocally } from '../platform/localFiles'
import { clearAiKey } from '../platform/secrets'
import { aiRoute } from '../platform/ai'
import type { Settings as AppSettings } from '../lib/appState'
import { todayISO } from '../lib/dates'
import { exportBackupFile, saveBackupLocally } from '../store/backup'
import { remindersOf, setReminders } from '../store/reminders'
import { SUGGESTED_TIMES, type ReminderSettings } from '../lib/reminders'
import {
  connectHealth,
  describeChanges,
  disconnectHealth,
  healthAvailability,
  importHealthCsv,
  syncHealth,
  allowWorkouts,
  workoutsAllowed,
} from '../store/health'
import { undoable } from '../store/undo'
import { syncNow } from '../store/boot'
import { useSeries } from '../store/selectors'
import { selectData, useStore } from '../store/useStore'
import { clearErrorLog, useErrorLog } from '../store/errorLog'
import { useUI } from '../store/useUI'
import { locale, t, type TKey } from '../i18n'
import { disableNutritionWrite, enableNutritionWrite } from '../store/healthWrite'
import { daysCsv, foodLogCsv } from '../lib/csvExport'
import { Switch } from '../components/ui/Switch'
import { DraftNumInput } from '../components/Numpad'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { Notice } from '../components/ui/Notice'
import { useFieldNote } from '../components/useFieldNote'

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="text-body font-semibold">{title}</h2>
      {subtitle && <p className="mb-3 text-label text-muted">{subtitle}</p>}
      <div className={subtitle ? '' : 'mt-3'}>{children}</div>
    </section>
  )
}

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

export function TrackerImport({ onDone }: { onDone?(): void } = {}) {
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
      setError(e instanceof Error ? e.message : String(e))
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
    setResult(t('{days} days, {entries} entries and {foods} foods imported.', { days: meta.dayCount, entries: meta.foodLogCount, foods: meta.foodCount }))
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
            {t('{days} days · {entries} entries · {foods} new foods', {
              days: pending.preview?.importedDays ?? pending.ds.meta.dayCount,
              entries: pending.preview?.importedEntries ?? pending.ds.meta.foodLogCount,
              foods: pending.preview?.newFoods ?? pending.ds.meta.foodCount,
            })}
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
              onDone?.()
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
            setError(e instanceof Error ? e.message : String(e))
          } finally {
            setReading(null)
          }
        }}
      />
    </Section>
  )
}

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

/**
 * Health Connect (Android app): read steps, weight and body fat. In the browser: CSV import as fallback.
 * Nothing is written to Health Connect, and your own values are never overwritten.
 */
/** Which weigh-in counts for a day when there are several (smart scale, Health Connect, openGym). */
export function DailyWeightSetting() {
  const mode = useStore((s) => s.settings.weightDaily) ?? 'first'
  const labels: Record<DailyWeight, TKey> = { first: 'First of the day', avg: 'Average of the day', last: 'Last of the day' }
  return (
    <Section title={t('Several weigh-ins a day')} subtitle={t('Which one counts for trend and expenditure. A weight you enter yourself always counts first.')}>
      <select
        className="field"
        aria-label={t('Several weigh-ins a day')}
        value={mode}
        onChange={(e) => useStore.getState().updateSettings({ weightDaily: e.target.value === 'first' ? undefined : (e.target.value as DailyWeight) })}
      >
        {DAILY_WEIGHTS.map((m) => (
          <option key={m} value={m}>
            {t(labels[m])}
          </option>
        ))}
      </select>
    </Section>
  )
}

/** Connections made before workouts were imported lack that permission: offer it once. */
function WorkoutsPermission({ onMessage }: { onMessage(m: string): void }) {
  const [allowed, setAllowed] = useState<boolean | null>(null)
  useEffect(() => {
    void workoutsAllowed()
      .then(setAllowed)
      .catch(() => setAllowed(null))
  }, [])
  if (allowed !== false) return null
  return (
    <div className="mt-3 rounded-control bg-surface-2 p-3 text-body">
      <p>{t('Workouts are not imported yet – for example your openGym trainings.')}</p>
      <button
        className="btn hit-44 mt-2 w-full"
        onClick={() =>
          void allowWorkouts()
            .then((ok) => {
              setAllowed(ok)
              onMessage(ok ? t('Workouts are imported from now on.') : t('Health Connect did not allow reading workouts.'))
            })
            .catch((e) => onMessage(t('Error: {msg}', { msg: e instanceof Error ? e.message : String(e) })))
        }
      >
        {t('Import workouts too')}
      </button>
    </div>
  )
}

export function HealthSettings() {
  const enabled = useStore((s) => s.settings.healthEnabled)
  const lastAt = useStore((s) => s.settings.healthLastSyncAt)
  const { showToast } = useUI.getState()
  const [availability, setAvailability] = useState<{ available: boolean; reason?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    void healthAvailability().then(setAvailability)
  }, [])

  const run = async (fn: () => Promise<string>) => {
    setBusy(true)
    try {
      setMsg(await fn())
    } catch (e) {
      setMsg(t('Error: {msg}', { msg: e instanceof Error ? e.message : String(e) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Section
        title={t('Health Connect')}
        subtitle={t('Imports steps, weigh-ins, body fat and workouts from Health Connect (e.g. a smart scale, your watch or openGym).')}
      >
        {!isNative() ? (
          <p className="text-label text-muted">{t('Health Connect is available in the Android app. In the browser, import a CSV file below.')}</p>
        ) : availability && !availability.available ? (
          <>
            <p className="text-label text-muted">
              {t('Health Connect is not available on this phone{reason}. On Android 13 and older, install the Health Connect app first.', {
                reason: availability.reason ? ` (${availability.reason})` : '',
              })}
            </p>
            <button className="btn mt-3 w-full" onClick={() => void import('@capgo/capacitor-health').then((m) => m.Health.openHealthConnectSettings())}>
              {t('Open Health Connect')}
            </button>
          </>
        ) : enabled ? (
          <>
            <p className="text-body">
              {t('Connected')} · {lastAt ? t('last import {date}', { date: new Date(lastAt).toLocaleString(locale()) }) : t('not imported yet')}
            </p>
            <p className="mt-1 text-label text-muted">
              {t('Runs when you open the app. Values you enter yourself always win; a weigh-in you edit here is no longer updated from Health Connect.')}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const c = await syncHealth({ days: 30 })
                    return c ? describeChanges(c) : t('Not connected')
                  })
                }
              >
                {t('Import now')}
              </button>
              <button
                className="btn"
                onClick={() => {
                  disconnectHealth()
                  showToast(t('Health Connect disconnected'))
                }}
              >
                {t('Disconnect')}
              </button>
            </div>
            <WorkoutsPermission onMessage={setMsg} />
            <NutritionWriteToggle onMessage={setMsg} />
            <button
              className="mt-2 w-full text-label text-muted underline underline-offset-4"
              onClick={() => void import('@capgo/capacitor-health').then((m) => m.Health.openHealthConnectSettings())}
            >
              {t('Manage permissions in Health Connect')}
            </button>
          </>
        ) : (
          <button
            className="btn btn-primary w-full"
            disabled={busy || !availability}
            onClick={() =>
              void run(async () => {
                const r = await connectHealth()
                return r.granted.length
                  ? `${t('Connected ({types}).', { types: r.granted.join(', ') })} ${r.changes ? describeChanges(r.changes) : ''}`
                  : t('No access granted. You can allow it in Health Connect at any time.')
              })
            }
          >
            {t('Connect Health Connect')}
          </button>
        )}
        {msg && <p className="mt-2 text-label text-muted">{msg}</p>}
      </Section>
      <Section
        title={t('Import from a CSV file')}
        subtitle={t('A CSV with a date column and any of steps, weight (kg), body fat (%) – e.g. exported from a health app.')}
      >
        <label className={`btn w-full cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <IconUpload />
          {t('Choose CSV file')}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void run(async () => describeChanges(await importHealthCsv(file)))
            }}
          />
        </label>
      </Section>
    </>
  )
}

/** Optional: write daily nutrition totals to Health Connect (4.5). */
function NutritionWriteToggle({ onMessage }: { onMessage(m: string | null): void }) {
  const on = useStore((s) => !!s.settings.healthWriteNutrition)
  const [busy, setBusy] = useState(false)
  return (
    <div className="mt-3 flex items-start gap-3 rounded-control bg-surface-2 p-3 text-body">
      <span className="min-w-0 flex-1">
        {t('Write nutrition to Health Connect')}
        <span className="block text-label text-muted">
          {t('Daily totals of calories, protein, fat and carbs for the last 30 days, updated when you log. Other apps can read them there.')}
        </span>
      </span>
      <Switch
        checked={on}
        disabled={busy}
        label={t('Write nutrition to Health Connect')}
        className="mt-0.5"
        onChange={async (checked) => {
          if (!checked) return disableNutritionWrite()
          setBusy(true)
          try {
            onMessage(
              (await enableNutritionWrite())
                ? t('Nutrition is written to Health Connect.')
                : t('No write access granted. You can allow it in Health Connect at any time.'),
            )
          } catch (err) {
            onMessage(t('Error: {msg}', { msg: err instanceof Error ? err.message : String(err) }))
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}

/** Reminders (Android app): local notifications at times you choose. */
export function ReminderSettingsPage() {
  const r = useStore((s) => remindersOf(s))
  const [msg, setMsg] = useState<string | null>(null)
  const rows = [
    ['weighIn', t('Morning weigh-in'), t('Daily')],
    ['log', t('Log your day'), t('Daily, in the evening')],
    ['checkIn', t('Weekly check-in'), t('On your check-in day')],
  ] as const
  const update = async (patch: Partial<ReminderSettings>) => {
    const ok = await setReminders(patch)
    setMsg(ok ? null : t('Notifications are not allowed. Allow them for openMacro in the Android settings.'))
  }
  if (!isNative()) {
    return (
      <Section title={t('Reminders')} subtitle={t("Reminders need the Android app – a web page can't send reliable notifications without a push server.")}>
        <p className="text-label text-muted">{t('Install the openMacro APK to get reminders for weighing in, logging and your check-in.')}</p>
      </Section>
    )
  }
  return (
    <Section title={t('Reminders')} subtitle={t('A gentle nudge at the time you choose. Everything stays on this phone.')}>
      <div className="divide-y divide-line">
        {rows.map(([key, title, sub]) => {
          const on = r[key] != null
          return (
            <div key={key} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-body">{title}</div>
                <div className="text-label text-muted">{sub}</div>
              </div>
              {on && (
                <input
                  type="time"
                  className="field !w-28 !py-1.5 text-right tabular-nums"
                  value={r[key] ?? ''}
                  aria-label={t('{name} time', { name: title })}
                  onChange={(e) => e.target.value && void update({ [key]: e.target.value })}
                />
              )}
              <Switch checked={on} label={title} onChange={(checked) => void update({ [key]: checked ? SUGGESTED_TIMES[key] : null })} />
            </div>
          )
        })}
      </div>
      {msg && <p className="mt-2 text-body">{msg}</p>}
    </Section>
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

const PARAMS: { key: keyof ExpenditureParams; label: TKey; hint: TKey; step: number; min: number; max: number }[] = [
  { key: 'rho', label: 'Tissue energy density (ρ)', hint: 'Tissue energy density, damped (up to 7500)', step: 50, min: 3000, max: 7500 },
  { key: 'windowK', label: 'Window in days', hint: 'Rolling window', step: 1, min: 7, max: 28 },
  { key: 'minLoggedDays', label: 'Minimum logged days', hint: 'in window, else holding', step: 1, min: 1, max: 28 },
  { key: 'minNutritionDaysPerWindow', label: 'Nutrition days per 7 days', hint: 'Holding rule (0 = off)', step: 1, min: 0, max: 7 },
  { key: 'minWeighInsPerWindow', label: 'Weigh-ins per 7 days', hint: 'Holding rule (0 = off)', step: 1, min: 0, max: 7 },
  { key: 'betaInit', label: 'Learning rate at the start (β)', hint: 'Learning rate, first 35 logged days', step: 0.001, min: 0, max: 1 },
  { key: 'betaSteady', label: 'Learning rate later (β)', hint: 'Learning rate afterwards', step: 0.001, min: 0, max: 1 },
  { key: 'maxDailyStep', label: 'Largest change per day', hint: 'Rate limiter', step: 0.1, min: 0, max: 100 },
  { key: 'stepGamma', label: 'Energy per step (γ)', hint: 'Step-informed feedforward', step: 0.001, min: 0, max: 0.1 },
  { key: 'baselineSteps', label: 'Baseline steps', hint: 'Reference for γ', step: 100, min: 1000, max: 30000 },
]

/** One parameter: plain name first, the default as example, "Saved" or the allowed range at the field ([M-06]). */
function ParamField({ p, value, onSave }: { p: (typeof PARAMS)[number]; value: number | undefined; onSave(v: number | null): void }) {
  const note = useFieldNote()
  return (
    <label className="block">
      <span className="block text-label">{t(p.label)}</span>
      <DraftNumInput
        className={`field tabular-nums ${value != null ? 'border-focus' : ''}`}
        placeholder={String(DEFAULT_EXPENDITURE_PARAMS[p.key])}
        initial={String(value ?? '')}
        label={t(p.label)}
        onCommit={(raw) => {
          if (!raw.trim()) {
            if (value != null) {
              onSave(null)
              note.saved()
            }
            return
          }
          const v = parseNum(raw)
          if (v == null || v < p.min || v > p.max) return note.invalid(t('Between {min} and {max}', { min: String(p.min), max: String(p.max) }))
          if (v === value) return
          onSave(v)
          note.saved()
        }}
        aria-describedby={`hint-${p.key}`}
      />
      <span id={`hint-${p.key}`} className="text-micro text-muted">
        {t(p.hint)}
      </span>
      {note.view}
    </label>
  )
}

export function Algorithm() {
  const algorithm = useStore((s) => s.settings.algorithm)
  const updateSettings = useStore((s) => s.updateSettings)
  const series = useSeries()
  const save = (key: keyof ExpenditureParams, v: number | null) => {
    const next = { ...useStore.getState().settings.algorithm }
    if (v == null || v === DEFAULT_EXPENDITURE_PARAMS[key]) delete next[key]
    else next[key] = v
    updateSettings({ algorithm: next })
  }
  return (
    <Section
      title={t('Algorithm')}
      subtitle={t('Expenditure V3. Current expenditure: {n} {unit}. Empty fields = default value.', { n: fmtE(series.baseTdee.at(-1)) })}
    >
      <Notice className="mb-3">{t('These values steer how your expenditure is estimated. The defaults are tested; change them only if you know why.')}</Notice>
      <div className="grid grid-cols-2 gap-3">
        {PARAMS.map((p) => (
          <ParamField key={p.key} p={p} value={algorithm[p.key]} onSave={(v) => save(p.key, v)} />
        ))}
      </div>
      <button
        className="btn mt-3 w-full"
        disabled={Object.keys(algorithm).length === 0}
        onClick={() => undoable(t('Defaults restored'), () => updateSettings({ algorithm: {} }))}
      >
        {t('Reset to defaults')}
      </button>
    </Section>
  )
}

/** Where AI requests go: direct, or the sync server at its address ("Via my server" counts only while syncing). */
const aiRecipient = (s: Pick<AppSettings, 'ai' | 'syncMode' | 'serverUrl'>) => (aiRoute(s) === 'server' ? `server:${s.serverUrl}` : 'direct')

export function SyncSettings() {
  const settings = useStore((s) => s.settings)
  // Sync mode or server address can move AI requests to another recipient: then the consent is asked again.
  const updateSettings = (patch: Partial<AppSettings>) => {
    const cur = useStore.getState().settings
    const next = { ...cur, ...patch }
    const ai = cur.ai?.consentAt && aiRecipient(cur) !== aiRecipient(next) ? { ai: { ...cur.ai, consentAt: undefined } } : {}
    useStore.getState().updateSettings({ ...patch, ...ai })
  }
  const sync = useUI((s) => s.sync)
  const [url, setUrl] = useState(settings.serverUrl)
  const [token, setToken] = useState(settings.syncToken)
  const [test, setTest] = useState<HealthResult | 'busy' | null>(null)
  const server = settings.syncMode === 'server'

  return (
    <Section title={t('Storage & Sync')}>
      <div className="mb-3 grid gap-2">
        {(
          [
            ['local', t('Standalone Local Mode'), t('No server. Everything stays in this browser (IndexedDB).')],
            ['server', t('Self-Hosted Pi Sync'), t('Syncs with your own openMacro server.')],
          ] as const
        ).map(([mode, title, desc]) => (
          <button
            key={mode}
            role="radio"
            aria-checked={settings.syncMode === mode}
            onClick={() => updateSettings(mode === 'server' ? { syncMode: 'server', serverUrl: url, syncToken: token } : { syncMode: 'local' })}
            className={`rounded-control border p-3 text-left ${settings.syncMode === mode ? 'chip-selected border-transparent' : 'border-line'}`}
          >
            <div className={`text-body font-medium ${settings.syncMode === mode ? 'text-accent' : ''}`}>{title}</div>
            <div className="text-label text-muted">{desc}</div>
          </button>
        ))}
      </div>
      <div className="space-y-2">
        <label className="block">
          <span className="text-label text-muted">{t('Server URL')}</span>
          <input
            className="field"
            placeholder="/api or https://pi.tailnet.ts.net/api"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => url !== settings.serverUrl && updateSettings({ serverUrl: url })}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label className="block">
          <span className="text-label text-muted">{t('Sync token (optional)')}</span>
          <input
            className="field"
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onBlur={() => token !== settings.syncToken && updateSettings({ syncToken: token })}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn"
            disabled={!url.trim() || test === 'busy'}
            onClick={async () => {
              setTest('busy')
              setTest(await checkServer({ serverUrl: url, syncToken: token }))
            }}
          >
            {test === 'busy' ? t('Testing…') : t('Test connection')}
          </button>
          <button className="btn" disabled={!server} onClick={() => void syncNow()}>
            {t('Sync now')}
          </button>
        </div>
        {test && test !== 'busy' && (
          <p className="flex items-start gap-1.5 text-label">
            {test.ok ? (
              `✓ ${t('Connected')} – ${test.hasState ? t('server already has data') : t('server is still empty')}`
            ) : (
              <>
                <IconInfo width={16} height={16} className="mt-px shrink-0" />
                {test.error}
              </>
            )}
          </p>
        )}
        <p className="text-label text-muted">
          {t('Status:')} {sync.state === 'local' ? t('local') : sync.state}
          {'lastSyncedAt' in sync && sync.lastSyncedAt ? ` · ${t('last {date}', { date: new Date(sync.lastSyncedAt).toLocaleTimeString(locale()) })}` : ''}
          {sync.state === 'error' ? ` · ${sync.error}` : ''}
        </p>
        {isInsecureSyncUrl(url) && (
          <p className="flex items-start gap-1.5 rounded-control bg-surface-2 p-2 text-label" role="alert">
            <IconInfo width={16} height={16} className="mt-px shrink-0" />
            {t(
              'This address uses plain http://, so your token and all data travel unencrypted. Use https:// (e.g. via Tailscale) unless the server runs on this device.',
            )}
          </p>
        )}
        <p className="text-micro text-muted">
          {t(
            'Changes from several devices are merged per day, entry, food and meal; if the same item changed on both, the newer one wins. An empty device takes the server data.',
          )}
        </p>
        <p className="text-micro text-muted">
          {t(
            'The very first sync of a device (or after this update) combines both sides completely – entries you deleted on only one device may come back once.',
          )}
        </p>
      </div>
    </Section>
  )
}

export function DeviceSettings() {
  const reset = useStore((s) => s.reset)
  const source = useStore((s) => s.source)
  const counts = {
    days: useStore((s) => Object.keys(s.days).length),
    logs: useStore((s) => s.foodLogs.length),
    foods: useStore((s) => s.foods.length),
  }
  const persisted = useUI((s) => s.storagePersisted)
  const [ask, setAsk] = useState(false)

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
      <button className="btn mt-3 w-full" onClick={() => setAsk(true)}>
        {t('Reset all data')}
      </button>
      <ConfirmSheet
        open={ask}
        title={t('Delete all local data?')}
        text={t('A backup file is saved first. This cannot be undone inside the app.')}
        confirmLabel={t('Delete everything on this device')}
        cancelLabel={t('Cancel')}
        onCancel={() => setAsk(false)}
        onConfirm={async () => {
          setAsk(false)
          // A backup file first (where the platform allows it); the reset itself has no undo.
          try {
            await saveBackupLocally()
          } catch {
            /* no file access here: reset anyway, as asked */
          }
          // "Everything on this device" includes what lives outside the app state: the AI key and the error log.
          // allSettled: a failing store must not stop the reset itself.
          await Promise.allSettled([clearAiKey(), clearErrorLog()])
          reset()
        }}
      />
    </Section>
  )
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
            <button className="btn" onClick={() => void clearErrorLog()}>
              {t('Clear')}
            </button>
          </div>
        </>
      )}
    </Section>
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
