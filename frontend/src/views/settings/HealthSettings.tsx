import { DAILY_WEIGHTS, type DailyWeight } from '../../lib/weighIns'
import { useEffect, useState } from 'react'
import { IconUpload } from '../../components/icons'
import { isNative } from '../../platform'
import {
  connectHealth,
  describeChanges,
  disconnectHealth,
  healthAvailability,
  importHealthCsv,
  syncHealth,
  allowWorkouts,
  workoutsAllowed,
} from '../../store/health'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { locale, t, type TKey } from '../../i18n'
import { disableNutritionWrite, enableNutritionWrite } from '../../store/healthWrite'
import { Switch } from '../../components/ui/Switch'
import { Section } from './shared'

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

/**
 * Health Connect (Android app): read steps, weight and body fat. In the browser: CSV import as fallback.
 * Nothing is written to Health Connect, and your own values are never overwritten.
 */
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
