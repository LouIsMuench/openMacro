import { cmToFtIn, ftInToCm, kgToLb, lbToKg, type UnitSystem } from '../lib/units'
import { useMemo, useState, type ReactNode } from 'react'
import { ACTIVITY_FACTORS, initialExpenditure, type ActivityLevel, type Sex } from '../lib/coachedProgram'
import { todayISO } from '../lib/dates'
import { eu, fmtE, parseNum, kg1 } from '../lib/format'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { IconInfo, IconUpload } from '../components/icons'
import { I18N_READY, LANGS, t, type TKey } from '../i18n'

const ACTIVITY_LABELS: Record<ActivityLevel, TKey> = {
  sedentary: 'Sedentary (little exercise)',
  light: 'Lightly active (1–3× exercise/week)',
  moderate: 'Moderately active (3–5×/week)',
  very: 'Very active (6–7×/week)',
  extra: 'Extremely active (physical job + exercise)',
}

const GOALS: { value: number; label: TKey; hint: TKey }[] = [
  { value: -0.5, label: 'Lose', hint: '−0.5 %/week' },
  { value: 0, label: 'Maintain', hint: '±0' },
  { value: 0.25, label: 'Gain', hint: '+0.25 %/week' },
]

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="text-body font-semibold">{title}</h2>
      <p className="mb-3 text-label text-muted">{subtitle}</p>
      {children}
    </section>
  )
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is passed in as children
    <label className="block">
      <span className="mb-1 block text-label text-muted">{label}</span>
      {children}
    </label>
  )
}

/** First-launch screen for an empty IndexedDB: onboarding, file import or dev seed. */
export function Onboarding() {
  const completeOnboarding = useStore((s) => s.completeOnboarding)
  const importTrackerFiles = useStore((s) => s.importTrackerFiles)
  const loadDevSeed = useStore((s) => s.loadDevSeed)
  const restoreBackup = useStore((s) => s.restoreBackup)
  const devSeedAvailable = useUI((s) => s.devSeedAvailable)
  const language = useStore((s) => s.settings.language)

  const [sex, setSex] = useState<Sex>('male')
  const [age, setAge] = useState('')
  // Units are chosen here and stored with the profile on start (changing the setting now would re-mount the screen).
  const [units, setUnits] = useState<UnitSystem>(useStore.getState().settings.unitSystem ?? 'metric')
  const imperial = units === 'imperial'
  const [height, setHeight] = useState('') // cm
  const [feet, setFeet] = useState('')
  const [inches, setInches] = useState('')
  const [weight, setWeight] = useState('') // kg or lb
  const [activity, setActivity] = useState<ActivityLevel>('light')
  const [goal, setGoal] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const typedWeight = parseNum(weight)
  const parsed = {
    ageYears: parseNum(age),
    heightCm: imperial ? ftInToCm(parseNum(feet), parseNum(inches)) : parseNum(height),
    weightKg: typedWeight == null ? null : imperial ? Math.round(lbToKg(typedWeight) * 100) / 100 : typedWeight,
  }
  const valid =
    parsed.ageYears != null &&
    parsed.ageYears >= 14 &&
    parsed.ageYears <= 100 &&
    parsed.heightCm != null &&
    parsed.heightCm >= 120 &&
    parsed.heightCm <= 230 &&
    parsed.weightKg != null &&
    parsed.weightKg >= 30 &&
    parsed.weightKg <= 300
  const missing = !age.trim() || (imperial ? !feet.trim() : !height.trim()) || !weight.trim()

  /** Switching units converts what was typed already. */
  function switchUnits(next: UnitSystem) {
    if (next === units) return
    if (next === 'imperial') {
      const cm = parseNum(height)
      if (cm != null && cm > 0) {
        const { ft, inch } = cmToFtIn(cm)
        setFeet(String(ft))
        setInches(String(inch))
      }
      if (typedWeight != null) setWeight(kg1(kgToLb(typedWeight)))
    } else {
      if (parsed.heightCm != null) setHeight(String(Math.round(parsed.heightCm)))
      if (parsed.weightKg != null) setWeight(kg1(parsed.weightKg))
    }
    setUnits(next)
  }
  const tdee = useMemo(
    () => (valid ? initialExpenditure({ sex, activity, ageYears: parsed.ageYears!, heightCm: parsed.heightCm!, weightKg: parsed.weightKg! }) : null),
    [valid, sex, activity, parsed.ageYears, parsed.heightCm, parsed.weightKg],
  )

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <main className="pt-safe pb-safe mx-auto max-w-xl space-y-4 px-4 py-6">
      <header className="mb-2">
        <div className="flex items-center justify-between">
          <h1 className="text-title font-semibold">openMacro</h1>
          {I18N_READY && (
            <select
              className="field !w-auto !py-1 text-body"
              aria-label={t('Language')}
              value={language ?? ''}
              onChange={(e) => useStore.getState().updateSettings({ language: (e.target.value || undefined) as 'en' | 'de' | undefined })}
            >
              <option value="">{t('Automatic')}</option>
              {LANGS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="text-label text-muted">{t('Your data stays on this device. Choose how you want to start.')}</p>
      </header>

      {error && (
        <p className="flex items-start gap-2 rounded-control border border-line bg-surface-2 p-3 text-body">
          <IconInfo width={20} height={20} className="shrink-0" />
          {error}
        </p>
      )}

      <Card title={t('Start fresh')} subtitle={t('Initial expenditure via Mifflin-St Jeor – it then adapts to your data.')}>
        <div className="mb-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Sex')}>
          {(['male', 'female'] as const).map((s) => (
            <button key={s} role="radio" aria-checked={sex === s} onClick={() => setSex(s)} className={`btn ${sex === s ? 'chip-selected' : ''}`}>
              {s === 'male' ? t('Male') : t('Female')}
            </button>
          ))}
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Units')}>
          {(['metric', 'imperial'] as const).map((u) => (
            <button key={u} role="radio" aria-checked={units === u} onClick={() => switchUnits(u)} className={`btn ${units === u ? 'chip-selected' : ''}`}>
              {u === 'metric' ? t('Metric (kg, cm)') : t('Imperial (lb, ft)')}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Labeled label={t('Age')}>
            <input className="field" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} placeholder={t('e.g. {n}', { n: 30 })} />
          </Labeled>
          {imperial ? (
            <fieldset className="min-w-0">
              <legend className="mb-1 block text-label text-muted">{t('Height (ft, in)')}</legend>
              <div className="grid grid-cols-2 gap-1">
                <input
                  className="field !px-2"
                  inputMode="numeric"
                  aria-label={t('Height: feet')}
                  value={feet}
                  onChange={(e) => setFeet(e.target.value)}
                  placeholder="5′"
                />
                <input
                  className="field !px-2"
                  inputMode="decimal"
                  aria-label={t('Height: inches')}
                  value={inches}
                  onChange={(e) => setInches(e.target.value)}
                  placeholder="11″"
                />
              </div>
            </fieldset>
          ) : (
            <Labeled label={t('Height (cm)')}>
              <input className="field" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder={t('e.g. {n}', { n: 180 })} />
            </Labeled>
          )}
          <Labeled label={t('Weight ({wu})', { wu: imperial ? 'lb' : 'kg' })}>
            <input
              className="field"
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder={t('e.g. {n}', { n: imperial ? 176 : 80 })}
            />
          </Labeled>
        </div>
        <div className="mt-2">
          <Labeled label={t('Activity')}>
            <select className="field" value={activity} onChange={(e) => setActivity(e.target.value as ActivityLevel)}>
              {(Object.keys(ACTIVITY_FACTORS) as ActivityLevel[]).map((a) => (
                <option key={a} value={a}>
                  {t(ACTIVITY_LABELS[a])}
                </option>
              ))}
            </select>
          </Labeled>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('Goal')}>
          {GOALS.map((g) => (
            <button
              key={g.value}
              role="radio"
              aria-checked={goal === g.value}
              onClick={() => setGoal(g.value)}
              className={`btn flex-col !gap-0 ${goal === g.value ? 'chip-selected' : ''}`}
            >
              <span>{t(g.label)}</span>
              <span className="text-micro text-muted">{t(g.hint)}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-label text-muted">
            {t('Initial expenditure')}
            <div className="text-body font-semibold text-text tabular-nums">{tdee ? `${fmtE(tdee)} ${eu()}` : '–'}</div>
          </div>
          <button
            className="btn btn-primary"
            disabled={!valid || !!busy}
            onClick={() => {
              useStore.getState().updateSettings({ unitSystem: imperial ? 'imperial' : undefined })
              completeOnboarding({
                sex,
                activity,
                goalRatePctPerWeek: goal,
                date: todayISO(),
                ...(parsed as { ageYears: number; heightCm: number; weightKg: number }),
              })
            }}
          >
            {t("Let's go")}
          </button>
        </div>
        {!valid && (
          <p className="mt-2 text-right text-label text-muted" data-testid="onboarding-hint">
            {missing
              ? t('Enter age, height and weight to start.')
              : t('Check the values: age 14–100, height {height}, weight {weight}.', {
                  height: imperial ? '3′ 11″–7′ 7″' : '120–230 cm',
                  weight: imperial ? '66–661 lb' : '30–300 kg',
                })}
          </p>
        )}
      </Card>

      <Card
        title={t('Import from another app')}
        subtitle={t(
          'Cronometer, MyFitnessPal or Lose It (.csv exports) and compatible spreadsheet exports (.xlsx/.csv). Files are read locally in your browser only.',
        )}
      >
        <label className={`btn w-full cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <IconUpload />
          {busy === 'import' ? t('Importing…') : t('Choose files')}
          <input
            type="file"
            multiple
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) void run('import', () => importTrackerFiles(files))
            }}
          />
        </label>
      </Card>

      <Card title={t('Restore a backup')} subtitle={t('Moving from the browser version or another device? Choose an openMacro backup file (.json).')}>
        <label className={`btn w-full cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <IconUpload />
          {busy === 'restore' ? t('Restoring…') : t('Choose backup file')}
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void run('restore', async () => restoreBackup(JSON.parse(await file.text())))
            }}
          />
        </label>
      </Card>

      {devSeedAvailable && (
        <Card title={t('Local dev seed')} subtitle={t('/local_seed.json found (visible in local development only).')}>
          <button className="btn w-full" disabled={!!busy} onClick={() => void run('seed', () => loadDevSeed())}>
            {busy === 'seed' ? t('Loading…') : t('Load Local Dev Seed')}
          </button>
        </Card>
      )}
    </main>
  )
}
