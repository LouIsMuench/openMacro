import { cmToFtIn, ftInToCm, kgToLb, lbToKg, type UnitSystem } from '../lib/units'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ACTIVITY_FACTORS, computeCoachedTargets, initialExpenditure, type ActivityLevel, type Sex } from '../lib/coachedProgram'
import { DEFAULT_SETTINGS } from '../lib/appState'
import { GOALS } from '../lib/checkIn'
import type { GoalType } from '../lib/checkIn'
import { todayISO } from '../lib/dates'
import { eu, fmtE, parseNum, kg1 } from '../lib/format'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { IconArchive, IconBack, IconInfo, IconPlus, IconUpload } from '../components/icons'
import { I18N_READY, LANGS, locale, t, type TKey } from '../i18n'
import { NumInput, NumpadHost, useNumpad } from '../components/Numpad'
import { Notice } from '../components/ui/Notice'
import { IconButton } from '../components/ui/IconButton'
import { ListRow } from '../components/ui/ListRow'
import { OptionTile } from '../components/ui/OptionTile'
import { Segmented } from '../components/Segmented'
import { TrackerImport } from './Settings'

const ACTIVITY_LABELS: Record<ActivityLevel, TKey> = {
  sedentary: 'Sedentary (little exercise)',
  light: 'Lightly active (1–3× exercise/week)',
  moderate: 'Moderately active (3–5×/week)',
  very: 'Very active (6–7×/week)',
  extra: 'Extremely active (physical job + exercise)',
}
/** "Lightly active (1–3× exercise/week)" → title and example. */
const splitLabel = (text: string) => {
  const m = text.match(/^(.*?)\s*\((.*)\)$/)
  return m ? { title: m[1], hint: m[2] } : { title: text, hint: '' }
}

const GOAL_TYPES: { type: GoalType; label: TKey }[] = [
  { type: 'cut', label: 'Lose' },
  { type: 'maintain', label: 'Maintain' },
  { type: 'bulk', label: 'Gain' },
]
const STEPS = 5

/** One field per row: label above, error under it (role alert, no colour) ([ON-02]). */
function Field({ label, error, children }: { label: string; error?: string | null; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is passed in as children
    <label className="block">
      <span className="mb-1 block text-label text-muted">{label}</span>
      {children}
      {error && (
        <span role="alert" className="mt-1 flex items-start gap-1.5 text-label">
          <IconInfo width={16} height={16} className="mt-px shrink-0" />
          {error}
        </span>
      )}
    </label>
  )
}

/**
 * First start for an empty IndexedDB, in five steps ([ON-01]): welcome (start fresh, import, backup), about you, daily
 * life, goal, and the start — expenditure and the four daily targets that follow. Inputs survive going back.
 */
export function Onboarding() {
  const completeOnboarding = useStore((s) => s.completeOnboarding)
  const loadDevSeed = useStore((s) => s.loadDevSeed)
  const restoreBackup = useStore((s) => s.restoreBackup)
  const devSeedAvailable = useUI((s) => s.devSeedAvailable)
  const language = useStore((s) => s.settings.language)
  // The app numpad is mounted by App only after the start; here it has to be mounted too, or number fields do nothing.
  const padOpen = useNumpad((s) => s.target != null)

  const [step, setStep] = useState(0)
  const [importing, setImporting] = useState(false)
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
  const [goalType, setGoalType] = useState<GoalType>('maintain')
  const [rate, setRate] = useState(0)
  const [goalWeight, setGoalWeight] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const backupInput = useRef<HTMLInputElement>(null)
  // Every step starts at the top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the step is the trigger
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step, importing])

  const typedWeight = parseNum(weight)
  const parsed = {
    ageYears: parseNum(age),
    heightCm: imperial ? ftInToCm(parseNum(feet), parseNum(inches)) : parseNum(height),
    weightKg: typedWeight == null ? null : imperial ? Math.round(lbToKg(typedWeight) * 100) / 100 : typedWeight,
  }
  const ageOk = parsed.ageYears != null && parsed.ageYears >= 14 && parsed.ageYears <= 100
  const heightOk = parsed.heightCm != null && parsed.heightCm >= 120 && parsed.heightCm <= 230
  const weightOk = parsed.weightKg != null && parsed.weightKg >= 30 && parsed.weightKg <= 300
  const valid = ageOk && heightOk && weightOk
  const missing = !age.trim() || (imperial ? !feet.trim() : !height.trim()) || !weight.trim()
  const heightRange = imperial ? '3′ 11″–7′ 7″' : '120–230 cm'
  const weightRange = imperial ? '66–661 lb' : '30–300 kg'
  const typedGoal = parseNum(goalWeight)
  const goalKg = typedGoal == null ? null : imperial ? Math.round(lbToKg(typedGoal) * 100) / 100 : typedGoal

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
      if (typedGoal != null) setGoalWeight(kg1(kgToLb(typedGoal)))
    } else {
      if (parsed.heightCm != null) setHeight(String(Math.round(parsed.heightCm)))
      if (parsed.weightKg != null) setWeight(kg1(parsed.weightKg))
      if (goalKg != null) setGoalWeight(kg1(goalKg))
    }
    setUnits(next)
  }
  const tdee = useMemo(
    () => (valid ? initialExpenditure({ sex, activity, ageYears: parsed.ageYears!, heightCm: parsed.heightCm!, weightKg: parsed.weightKg! }) : null),
    [valid, sex, activity, parsed.ageYears, parsed.heightCm, parsed.weightKg],
  )
  // The same targets the plan shows after the start ([ON-03]): no new formula, the defaults of a new profile.
  const targets =
    tdee != null && parsed.weightKg != null
      ? computeCoachedTargets({
          currentBaseTdee: tdee,
          currentTrendWeight: parsed.weightKg,
          goalRatePctPerWeek: rate,
          proteinGPerKg: DEFAULT_SETTINGS.proteinGPerKg,
          fatCalorieShare: DEFAULT_SETTINGS.fatCalorieShare,
        })
      : null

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

  const start = () => {
    useStore.getState().updateSettings({ unitSystem: imperial ? 'imperial' : undefined })
    completeOnboarding({
      sex,
      activity,
      goalRatePctPerWeek: rate,
      date: todayISO(),
      ...(parsed as { ageYears: number; heightCm: number; weightKg: number }),
    })
    if (goalKg != null && goalKg >= 30 && goalKg <= 300 && rate !== 0) useStore.getState().editGoal({ goalWeight: goalKg })
  }

  // Why "Next" is locked, said under it ([D-04]).
  const reason =
    step === 1 && !valid
      ? missing
        ? t('Enter age, height and weight to start.')
        : t('Check the values: age 14–100, height {height}, weight {weight}.', { height: heightRange, weight: weightRange })
      : null

  const language_ = I18N_READY && (
    <select
      className="field !w-auto"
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
  )

  const errorNotice = error && (
    <Notice>
      <p>{t('That file could not be read. Check that it is an export from this app or a supported spreadsheet.')}</p>
      <details className="mt-1 text-label">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium">{t('Details')}</summary>
        <p className="break-words">{error}</p>
      </details>
    </Notice>
  )

  // --- Welcome / import
  if (step === 0) {
    if (importing)
      return (
        <main className="pt-safe pb-safe mx-auto max-w-xl space-y-3 px-4 py-4">
          <div className="flex items-center gap-2">
            <IconButton label={t('Back')} onClick={() => setImporting(false)} on="bg">
              <IconBack width={24} height={24} />
            </IconButton>
            <h1 className="text-section font-semibold">{t('Import data')}</h1>
          </div>
          <TrackerImport />
        </main>
      )
    return (
      <main className="pt-safe pb-safe mx-auto max-w-xl space-y-4 px-4 py-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-title font-semibold">openMacro</h1>
            <p className="text-body text-muted">{t('Your data stays on this device.')}</p>
          </div>
          {language_}
        </header>
        {errorNotice}
        <section className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          <ListRow Icon={IconPlus} title={t('Start fresh')} subtitle={t('Answer a few questions, get your daily targets.')} onClick={() => setStep(1)} />
          <ListRow
            Icon={IconUpload}
            title={t('Import data')}
            subtitle={t('CSV exports of common tracking apps and compatible spreadsheets')}
            onClick={() => setImporting(true)}
          />
          <ListRow
            Icon={IconArchive}
            title={busy === 'restore' ? t('Restoring…') : t('Restore a backup')}
            subtitle={t('Moving from the browser version or another device? Choose an openMacro backup file (.json).')}
            onClick={() => backupInput.current?.click()}
          />
          {devSeedAvailable && (
            <ListRow
              Icon={IconArchive}
              title={busy === 'seed' ? t('Loading…') : t('Load Local Dev Seed')}
              subtitle={t('/local_seed.json found (visible in local development only).')}
              onClick={() => void run('seed', () => loadDevSeed())}
            />
          )}
        </section>
        <input
          ref={backupInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void run('restore', async () => restoreBackup(JSON.parse(await file.text())))
          }}
        />
      </main>
    )
  }

  const titles: TKey[] = ['About you', 'Daily life', 'Goal', 'Your start']
  const g = GOALS[goalType]
  const kgPerWeek = parsed.weightKg != null ? (rate / 100) * parsed.weightKg : null

  return (
    <>
      <main className={`pt-safe mx-auto flex min-h-dvh max-w-xl flex-col px-4 ${padOpen ? 'pb-80' : ''}`}>
        <header className="flex items-center gap-2 py-3">
          <IconButton label={t('Back')} onClick={() => setStep(step - 1)} on="bg">
            <IconBack width={24} height={24} />
          </IconButton>
          {/* Progress: five segments ([ON-01]). */}
          <div className="flex flex-1 gap-1" role="img" aria-label={t('Step {n} of 5', { n: step + 1 })}>
            {Array.from({ length: STEPS }, (_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-text' : 'bg-track'}`} />
            ))}
          </div>
        </header>
        <h1 className="pb-4 text-title font-semibold">{t(titles[step - 1])}</h1>

        <div className="flex-1 space-y-4 pb-6">
          {step === 1 && (
            <>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Sex')}>
                <OptionTile selected={sex === 'male'} onClick={() => setSex('male')} title={t('Male')} />
                <OptionTile selected={sex === 'female'} onClick={() => setSex('female')} title={t('Female')} />
              </div>
              <Segmented
                label={t('Units')}
                stretch
                value={units}
                onChange={switchUnits}
                options={[
                  ['metric', t('Metric (kg, cm)')],
                  ['imperial', t('Imperial (lb, ft)')],
                ]}
              />
              <Field label={t('Age')} error={age.trim() && !ageOk ? t('Age between 14 and 100') : null}>
                <NumInput
                  className="field !h-12"
                  integer
                  label={t('Age')}
                  value={age}
                  onChange={setAge}
                  placeholder={t('e.g. {n}', { n: 30 })}
                  unit={t('years')}
                />
              </Field>
              {imperial ? (
                <fieldset>
                  <legend className="mb-1 block text-label text-muted">{t('Height (ft, in)')}</legend>
                  <div className="grid grid-cols-2 gap-2">
                    <NumInput className="field !h-12" integer aria-label={t('Height: feet')} value={feet} onChange={setFeet} placeholder="5′" />
                    <NumInput className="field !h-12" aria-label={t('Height: inches')} value={inches} onChange={setInches} placeholder="11″" />
                  </div>
                  {feet.trim() && !heightOk && (
                    <span role="alert" className="mt-1 flex items-start gap-1.5 text-label">
                      <IconInfo width={16} height={16} className="mt-px shrink-0" />
                      {t('Height between {range}', { range: heightRange })}
                    </span>
                  )}
                </fieldset>
              ) : (
                <Field label={t('Height (cm)')} error={height.trim() && !heightOk ? t('Height between {range}', { range: heightRange }) : null}>
                  <NumInput
                    className="field !h-12"
                    label={t('Height (cm)')}
                    value={height}
                    onChange={setHeight}
                    placeholder={t('e.g. {n}', { n: 180 })}
                    unit="cm"
                  />
                </Field>
              )}
              <Field
                label={t('Weight ({wu})', { wu: imperial ? 'lb' : 'kg' })}
                error={weight.trim() && !weightOk ? t('Weight between {range}', { range: weightRange }) : null}
              >
                <NumInput
                  className="field !h-12"
                  label={t('Weight ({wu})', { wu: imperial ? 'lb' : 'kg' })}
                  value={weight}
                  onChange={setWeight}
                  placeholder={t('e.g. {n}', { n: imperial ? 176 : 80 })}
                  unit={imperial ? 'lb' : 'kg'}
                />
              </Field>
            </>
          )}

          {step === 2 && (
            <div className="grid gap-2" role="radiogroup" aria-label={t('Activity')}>
              {(Object.keys(ACTIVITY_FACTORS) as ActivityLevel[]).map((a) => {
                const { title, hint } = splitLabel(t(ACTIVITY_LABELS[a]))
                return <OptionTile key={a} selected={activity === a} onClick={() => setActivity(a)} title={title} hint={hint} />
              })}
            </div>
          )}

          {step === 3 && (
            <>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('Goal')}>
                {GOAL_TYPES.map(({ type, label }) => (
                  <OptionTile
                    key={type}
                    selected={goalType === type}
                    onClick={() => {
                      setGoalType(type)
                      setRate(GOALS[type].default)
                    }}
                    title={t(label)}
                  />
                ))}
              </div>
              {goalType !== 'maintain' && (
                <>
                  <label className="block">
                    <span className="mb-1 flex items-baseline justify-between text-body">
                      <span>{t('Rate')}</span>
                      <span className="font-semibold tabular-nums">
                        {`${rate > 0 ? '+' : ''}${rate.toLocaleString(locale(), { maximumFractionDigits: 2 })} %`}
                        {kgPerWeek != null && (
                          <span className="font-normal text-muted">
                            {' '}
                            · {kgPerWeek > 0 ? '+' : ''}
                            {kg1(imperial ? kgToLb(kgPerWeek) : kgPerWeek)} {imperial ? 'lb' : 'kg'} {t('per week')}
                          </span>
                        )}
                      </span>
                    </span>
                    <input
                      type="range"
                      className="w-full accent-[var(--color-accent)]"
                      aria-label={t('Rate')}
                      min={g.min}
                      max={g.max}
                      step={g.step}
                      value={rate}
                      onChange={(e) => setRate(Math.round(Number(e.target.value) * 100) / 100)}
                    />
                  </label>
                  <Field label={t('Goal weight (optional)')}>
                    <NumInput
                      className="field !h-12"
                      label={t('Goal weight (optional)')}
                      value={goalWeight}
                      onChange={setGoalWeight}
                      placeholder={t('e.g. {n}', { n: imperial ? 165 : 75 })}
                      unit={imperial ? 'lb' : 'kg'}
                    />
                  </Field>
                </>
              )}
            </>
          )}

          {step === 4 && targets && tdee != null && (
            <>
              <section className="rounded-card bg-surface p-4" data-testid="onboarding-start">
                <div className="text-label text-muted">{t('Estimated expenditure')}</div>
                <div className="text-hero tabular-nums">
                  {fmtE(tdee)} <span className="text-body font-normal text-muted">{eu()}</span>
                </div>
                <div className="mt-4 text-label text-muted">{t('Daily targets')}</div>
                <dl className="mt-1 grid grid-cols-4 gap-2 tabular-nums">
                  {(
                    [
                      [fmtE(targets.kcal), eu()],
                      [String(targets.proteinG), t('Protein')],
                      [String(targets.fatG), t('Fat')],
                      [String(targets.carbsG), t('Carbs')],
                    ] as const
                  ).map(([v, l]) => (
                    <div key={l}>
                      <dd className="text-value">{v}</dd>
                      <dt className="text-label text-muted">{l}</dt>
                    </div>
                  ))}
                </dl>
              </section>
              <p className="text-body text-muted">{t('The first weeks are an estimate. It gets more accurate with every day you log.')}</p>
            </>
          )}
        </div>

        {/* Fixed footer: the one main button, with the reason when it is locked. */}
        <div className="pb-safe sticky bottom-0 -mx-4 border-t border-line bg-bg px-4 py-3">
          {step < 4 ? (
            <button className="btn btn-primary w-full" disabled={!!reason} onClick={() => setStep(step + 1)}>
              {t('Next')}
            </button>
          ) : (
            <button className="btn btn-primary w-full" disabled={!valid || !!busy} onClick={start}>
              {t("Let's go")}
            </button>
          )}
          {reason && (
            <p className="mt-2 text-center text-label text-muted" data-testid="onboarding-hint">
              {reason}
            </p>
          )}
        </div>
      </main>
      <NumpadHost />
    </>
  )
}
