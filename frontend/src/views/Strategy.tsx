import { locale, t, tn, type TKey } from '../i18n'
import { useEffect, useState, type ReactNode } from 'react'
import { IconCalendar, IconCheck, IconFlame, IconPencil, IconPlus, IconTarget } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { clampGoalRate, GOALS, goalTypeOf, type GoalType } from '../lib/checkIn'
import { describeCheckIn, explainCheckIn } from '../lib/coaching'
import { computeCoachedTargets, manualTargets, minFatShare } from '../lib/coachedProgram'
import { todayISO } from '../lib/dates'
import { eu, fmt0, fmt1, fmtE, formatDate, fromEnergy, kg1, parseNum, roundE, signed } from '../lib/format'
import { change, kgPerWeek, type Pace, paceOf, projectedEndDate, rateFromKgPerWeek, WEEKS_PER_MONTH } from '../lib/goalPlan'
import { WeightRuler } from '../components/WeightRuler'
import { daysUntilCheckIn } from '../lib/insights'
import { projectionText, useBasis, useGoalProjection, useTargets } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Segmented } from '../components/Segmented'
import { distributeWeekly, highDayOffsets, UNIFORM } from '../lib/program'
import type { MacroTargets } from '../lib/coachedProgram'

// Monday-based week letters in the app language (2026-11-02 is a Monday).
const weekdays = () => Array.from({ length: 7 }, (_, i) => formatDate(`2026-11-0${2 + i}`, 'dayLetter'))
const GOAL_LABEL: Record<GoalType, TKey> = { cut: 'Weight Loss Goal', maintain: 'Maintenance Goal', bulk: 'Weight Gain Goal' }
const TYPE_LABEL: Record<GoalType, TKey> = { cut: 'Lose', maintain: 'Maintain', bulk: 'Gain' }
const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString(locale(), { maximumFractionDigits: 2 })} %`

function CheckInRing({ daysLeft }: { daysLeft: number }) {
  const r = 92,
    c = 2 * Math.PI * r
  const frac = (7 - daysLeft) / 7
  return (
    <div className="relative mx-auto h-[220px] w-[220px]">
      <svg width="220" height="220" viewBox="0 0 220 220" className="-rotate-90">
        <circle cx="110" cy="110" r={r} fill="none" stroke="var(--color-surface-3)" strokeWidth="8" />
        <circle
          cx="110"
          cy="110"
          r={r}
          fill="none"
          stroke="var(--color-carbs)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${c * Math.max(0.02, frac)} ${c}`}
        />
        <circle cx="110" cy="110" r={r - 14} fill="none" stroke="var(--color-text)" strokeWidth="5" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {daysLeft > 0 ? (
          <>
            <div className="text-[34px] font-black leading-none">{tn(daysLeft, '{n} DAY', '{n} DAYS')}</div>
            <div className="mt-1 text-sm">{t('until check-in')}</div>
          </>
        ) : (
          <>
            <div className="text-[26px] font-black leading-none">{t('CHECK-IN')}</div>
            <div className="mt-1 text-sm">{t('is due')}</div>
          </>
        )}
      </div>
    </div>
  )
}

function ProgramBars({ days }: { days: MacroTargets[] }) {
  const total = Math.max(1, ...days.map((d) => 4 * d.proteinG + 9 * d.fatG + 4 * d.carbsG))
  const h = (k: number) => `${Math.max(16, (k / total) * 190)}px`
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {weekdays().map((d, i) => {
        const { kcal, proteinG: p, fatG: f, carbsG: c } = days[i]
        return (
          <div key={i} className="flex flex-col items-stretch justify-end gap-1 text-center text-[11px] font-semibold text-ink">
            <span className="mx-auto rounded-full bg-kcal px-1.5 py-0.5 tabular-nums text-on-kcal">{roundE(kcal)}</span>
            <span className="grid place-items-center rounded-md bg-protein text-on-protein" style={{ height: h(4 * p) }}>
              {p} {t('P')}
            </span>
            <span className="grid place-items-center rounded-md bg-fat text-on-fat" style={{ height: h(9 * f) }}>
              {f} {t('F')}
            </span>
            <span className="grid place-items-center rounded-md bg-carbs text-on-carbs" style={{ height: h(4 * c) }}>
              {c} {t('C')}
            </span>
            <span className="mt-1 text-sm font-medium text-text">{d}</span>
          </div>
        )
      })}
    </div>
  )
}

function PillButton({ children, onClick }: { children: ReactNode; onClick(): void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-3.5 py-2 text-sm active:bg-surface-3">
      {children}
    </button>
  )
}

function Slider({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  hint,
}: {
  label: string
  value: number
  display: ReactNode
  min: number
  max: number
  step: number
  onChange(v: number): void
  hint?: string
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between text-[15px]">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{display}</span>
      </div>
      <input
        type="range"
        className="w-full accent-[var(--color-carbs)]"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </label>
  )
}

const PACE_LABEL: Record<Pace, TKey> = {
  slower: 'Slower',
  moderate: 'Moderate (Recommended)',
  fast: 'Fast',
  caution: 'Faster (Use Caution)',
}

/** A number field that shows the formatted value and only commits on Enter / leaving the field. */
function RateField({ value, unit, onCommit, label }: { value: number; unit: string; onCommit(v: number): void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const n = draft == null ? null : parseNum(draft)
    if (n != null && Number.isFinite(n)) onCommit(Math.abs(n))
    setDraft(null)
  }
  return (
    <label className="flex min-w-0 items-baseline gap-1 rounded-xl border border-line px-3 py-2.5">
      <input
        className="w-full min-w-0 bg-transparent text-[15px] tabular-nums outline-none"
        inputMode="decimal"
        aria-label={label}
        value={draft ?? value.toLocaleString(locale(), { maximumFractionDigits: 2 })}
        onFocus={(e) => {
          setDraft(e.target.value)
          e.target.select()
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span className="shrink-0 text-sm text-muted">{unit}</span>
    </label>
  )
}

/** Goal sheet: new goal phase or edit the current one — target weight on a ruler, rate in % and kg, budget and end date. */
export function GoalSheet() {
  const sheet = useUI((s) => s.sheet)
  const open = sheet === 'goal'
  const goals = useStore((s) => s.goals)
  const settings = useStore((s) => s.settings)
  const basis = useBasis()
  const { startGoal, editGoal } = useStore.getState()
  const { openSheet, showToast } = useUI.getState()
  const current = goals.at(-1)
  const [mode, setMode] = useState<'new' | 'edit'>('edit')
  const [type, setType] = useState<GoalType>('maintain')
  const [rate, setRate] = useState(0)
  const [goalWeight, setGoalWeight] = useState<number | null>(null)
  const [weightText, setWeightText] = useState<string | null>(null)
  const trend = basis?.trendWeight ?? null
  const today = todayISO()

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form once when the sheet opens
  useEffect(() => {
    if (!open) return
    const r = current?.rate ?? settings.goalRatePctPerWeek
    setType(goalTypeOf(r))
    setRate(r)
    setGoalWeight(current?.goalWeight ?? null)
    setWeightText(null)
    setMode(current ? 'edit' : 'new')
  }, [open])

  const sign = type === 'cut' ? -1 : 1
  const kgWeek = trend != null ? kgPerWeek(rate, trend) : null
  const budget =
    basis &&
    computeCoachedTargets({
      currentBaseTdee: basis.tdee,
      currentTrendWeight: basis.trendWeight,
      goalRatePctPerWeek: type === 'maintain' ? 0 : rate,
      proteinGPerKg: settings.proteinGPerKg,
      fatCalorieShare: settings.fatCalorieShare,
    }).kcal
  const end = type !== 'maintain' && trend != null ? projectedEndDate(trend, goalWeight, rate, today) : null
  const rulerValue = goalWeight ?? Math.round((trend ?? 75) + sign * 5)

  const pickType = (g: GoalType) => {
    setType(g)
    setRate(GOALS[g].default)
    if (g === 'maintain') setGoalWeight(null)
  }
  /** Moving the target past the current weight switches between losing and gaining. */
  const pickWeight = (v: number) => {
    setGoalWeight(v)
    if (trend == null) return
    if (v < trend && type === 'bulk') {
      setType('cut')
      setRate(GOALS.cut.default)
    } else if (v > trend && type === 'cut') {
      setType('bulk')
      setRate(GOALS.bulk.default)
    }
  }
  const setRateAbs = (pctAbs: number) => setRate(clampGoalRate(type, sign * pctAbs))
  const setKgAbs = (kgAbs: number) => {
    if (trend != null) setRateAbs(Math.abs(rateFromKgPerWeek(kgAbs, trend)))
  }

  const save = () => {
    const patch = { rate: type === 'maintain' ? 0 : rate, goalWeight: type === 'maintain' ? null : goalWeight }
    if (mode === 'new') startGoal(patch, today)
    else editGoal(patch)
    showToast(mode === 'new' ? t('New goal started') : t('Goal saved'))
    openSheet(null)
  }

  const periods = [
    [1, t('Per Week')],
    [WEEKS_PER_MONTH, t('Per Month')],
  ] as const

  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={mode === 'new' ? t('New Goal') : t('Edit Goal')}>
      <div className="space-y-6 p-5 pb-8">
        {current && (
          <Segmented
            label={t('Goal')}
            className="mx-auto"
            value={mode}
            onChange={setMode}
            options={[
              ['edit', t('Edit current')],
              ['new', t('New goal')],
            ]}
          />
        )}
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(GOALS) as GoalType[]).map((g) => (
            <button
              key={g}
              onClick={() => pickType(g)}
              className={`rounded-2xl py-3 text-[15px] font-medium ${type === g ? 'bg-text text-bg' : 'bg-surface-2'}`}
            >
              {t(TYPE_LABEL[g])}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-carbs/15 p-3.5">
            <div className="text-lg font-bold tabular-nums" data-testid="goal-budget">
              {budget != null ? `${fmtE(budget)} ${eu()}` : '–'}
            </div>
            <div className="text-xs text-muted">{t('initial daily budget')}</div>
          </div>
          <div className="rounded-2xl bg-surface-2 p-3.5">
            <div className="text-lg font-bold" data-testid="goal-end">
              {end ? formatDate(end, 'medium') : '–'}
            </div>
            <div className="text-xs text-muted">{t('projected end date')}</div>
          </div>
        </div>

        {type !== 'maintain' && (
          <>
            <section>
              <h3 className="text-lg font-bold">{t('What is your target weight?')}</h3>
              <label className="mx-auto mt-2 flex w-36 items-baseline justify-center gap-1">
                <input
                  className="w-20 bg-transparent text-center text-2xl font-bold tabular-nums outline-none"
                  inputMode="decimal"
                  aria-label={t('Goal weight')}
                  placeholder="–"
                  value={weightText ?? (goalWeight != null ? kg1(goalWeight) : '')}
                  onFocus={(e) => {
                    setWeightText(e.target.value)
                    e.target.select()
                  }}
                  onChange={(e) => setWeightText(e.target.value)}
                  onBlur={() => {
                    const n = weightText == null ? null : parseNum(weightText)
                    if (n != null && n >= 30 && n <= 250) pickWeight(Math.round(n * 10) / 10)
                    setWeightText(null)
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
                <span className="text-muted">kg</span>
              </label>
              <WeightRuler value={rulerValue} current={trend} onChange={pickWeight} label={t('Target weight')} />
            </section>

            <section className="space-y-3">
              <h3 className="text-lg font-bold">{t('What is your target goal rate?')}</h3>
              <div className="flex justify-center">
                <span
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${paceOf(rate) === 'caution' ? 'bg-fat/20 text-fat' : 'bg-surface-2'}`}
                  data-testid="goal-pace"
                >
                  {t(PACE_LABEL[paceOf(rate)])}
                </span>
              </div>
              <Slider
                label={t('Rate')}
                value={rate}
                min={GOALS[type].min}
                max={GOALS[type].max}
                step={GOALS[type].step}
                onChange={(v) => setRate(clampGoalRate(type, v))}
                display={
                  <>
                    {pct(rate)}
                    <span className="text-xs font-normal text-muted"> {t('/week')}</span>
                  </>
                }
              />
              {kgWeek != null && (
                <div className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 text-sm">
                  {periods.map(([f, label]) => (
                    <div key={f} className="contents">
                      <span className="text-muted">{sign < 0 ? '−' : '+'}</span>
                      <RateField value={Math.round(Math.abs(kgWeek) * f * 100) / 100} unit="kg" label={`kg ${label}`} onCommit={(v) => setKgAbs(v / f)} />
                      <RateField
                        value={Math.round(Math.abs(rate) * f * 100) / 100}
                        unit={t('% BW')}
                        label={`${t('% BW')} ${label}`}
                        onCommit={(v) => setRateAbs(v / f)}
                      />
                      <span className="whitespace-nowrap">{label}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <button className="btn btn-primary w-full !rounded-full !py-3 text-base" onClick={save}>
          {mode === 'new' ? t('Start goal') : t('Save')}
        </button>
      </div>
    </Sheet>
  )
}

/** Program sheet: protein / fat preferences of the coached program. */
export function ProgramSheet() {
  const open = useUI((s) => s.sheet === 'program')
  const settings = useStore((s) => s.settings)
  const targets = useTargets()
  const basis = useBasis()
  // The share below which 0.7 g/kg wins anyway (based on the calories the coach would set now).
  const coachedKcal = basis
    ? computeCoachedTargets({ currentBaseTdee: basis.tdee, currentTrendWeight: basis.trendWeight, goalRatePctPerWeek: settings.goalRatePctPerWeek }).kcal
    : 0
  const fatMin = basis ? minFatShare(basis.trendWeight, coachedKcal) : 0.15
  const { updateSettings } = useStore.getState()
  const { openSheet } = useUI.getState()
  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={t('Program')} size="auto">
      <div className="space-y-6 p-5">
        <Segmented
          label={t('Targets')}
          className="mx-auto"
          value={settings.manualTargets ? 'manual' : 'coached'}
          onChange={(m) =>
            updateSettings({
              manualTargets: m === 'manual' ? { kcal: targets?.kcal ?? 2000, proteinG: targets?.proteinG ?? 150, fatG: targets?.fatG ?? 65 } : undefined,
            })
          }
          options={[
            ['coached', t('Coached')],
            ['manual', t('Manual')],
          ]}
        />
        {settings.manualTargets ? (
          <ManualTargetsForm />
        ) : (
          <>
            <p className="text-sm text-muted">
              {settings.program
                ? t('Custom program – more calories on some days, the same weekly total. Changes apply at the next check-in.')
                : t('Coached program – same targets on all 7 days. Changes apply at the next check-in.')}
            </p>
            <WeekDistribution />
            <Slider
              label={t('Protein')}
              value={settings.proteinGPerKg}
              min={1.2}
              max={3.3}
              step={0.1}
              onChange={(v) => updateSettings({ proteinGPerKg: Math.round(v * 10) / 10 })}
              display={
                <>
                  {settings.proteinGPerKg.toLocaleString(locale())} <span className="text-xs font-normal text-muted">{t('g/kg trend')}</span>
                </>
              }
              hint={t('Default 2.2 g/kg')}
            />
            <Slider
              label={t('Fat share')}
              value={Math.max(settings.fatCalorieShare, fatMin)}
              min={fatMin}
              max={0.45}
              step={0.01}
              onChange={(v) => updateSettings({ fatCalorieShare: Math.max(fatMin, Math.round(v * 100) / 100) })}
              display={
                <>
                  {Math.round(Math.max(settings.fatCalorieShare, fatMin) * 100)} <span className="text-xs font-normal text-muted">{t('% of kcal')}</span>
                </>
              }
              hint={
                fatMin > 0.15
                  ? t('At least {n} % here: below that, the minimum of 0.7 g/kg ({g} g) applies anyway. Remainder → carbs.', {
                      n: Math.round(fatMin * 100),
                      g: fmt0(0.7 * (basis?.trendWeight ?? 0)),
                    })
                  : t('At least 0.7 g/kg. Remainder → carbs.')
              }
            />
            <button className="btn btn-primary w-full !rounded-full !py-3 text-base" onClick={() => openSheet('checkin')}>
              {t('Continue to check-in')}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}

/** One "What changed?" row: the weekly average of a target, compared with the current program. */
function ChangeRow({ icon, what, before, after, unit }: { icon: ReactNode; what: string; before: number | null; after: number; unit: string }) {
  const c = change(before, after)
  const amount = `${c.by} ${unit}`
  return (
    <li className="flex items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold">{icon}</span>
      <span>
        <span className="block text-xs text-muted">{t('Average {what} next week', { what })}</span>
        <span className="font-semibold">
          {c.dir === 'up' ? t('Increases by {n}', { n: amount }) : c.dir === 'down' ? t('Decreases by {n}', { n: amount }) : t('Remains the same')}
        </span>
      </span>
    </li>
  )
}

const average = (days: MacroTargets[], key: 'kcal' | 'proteinG' | 'fatG' | 'carbsG') => days.reduce((a, d) => a + d[key], 0) / days.length

/** Program update (weekly check-in): the new week, what changes and why; accept or keep the current targets. */
export function CheckInSheet() {
  const open = useUI((s) => s.sheet === 'checkin')
  const settings = useStore((s) => s.settings)
  const targets = useStore((s) => s.targets)
  const basis = useBasis()
  const { checkIn, declineCheckIn } = useStore.getState()
  const { openSheet, showToast } = useUI.getState()
  const next =
    basis &&
    computeCoachedTargets({
      currentBaseTdee: basis.tdee,
      currentTrendWeight: basis.trendWeight,
      goalRatePctPerWeek: settings.goalRatePctPerWeek,
      proteinGPerKg: settings.proteinGPerKg,
      fatCalorieShare: settings.fatCalorieShare,
    })
  const why =
    next && basis
      ? describeCheckIn(
          explainCheckIn(
            targets ? { kcal: targets.kcal, tdee: targets.basisTdee, trendWeight: targets.basisTrendWeight, goalRate: targets.basisGoalRate } : null,
            { kcal: next.kcal, tdee: basis.tdee, trendWeight: basis.trendWeight, goalRate: settings.goalRatePctPerWeek },
          ),
        )
      : null
  const offsets = settings.program ? highDayOffsets(settings.program.highDays, settings.program.extraKcal) : UNIFORM
  const week = next ? distributeWeekly(next, offsets) : null
  const before = targets ? distributeWeekly(targets, offsets) : null
  const avg = (days: MacroTargets[] | null, key: 'kcal' | 'proteinG' | 'fatG' | 'carbsG') => (days ? average(days, key) : null)
  const close = () => openSheet(null)

  return (
    <Sheet open={open} onClose={close} title={t('Program Update')}>
      <div className="space-y-6 p-5 pb-8">
        {settings.manualTargets && (
          <p className="rounded-xl bg-surface-2 p-3 text-sm" data-testid="manual-note">
            {t('You use manual targets – the check-in shows what the coach would suggest, but your targets stay as they are until you switch back to Coached.')}
          </p>
        )}
        {basis && next && week ? (
          <>
            <h3 className="text-center text-2xl font-black">{t('Your program update is here!')}</h3>
            <ProgramBars days={week} />
            <section>
              <h3 className="mb-3 text-lg font-bold">{t('What changed?')}</h3>
              <ul className="space-y-3" data-testid="checkin-changes">
                <ChangeRow
                  icon={<IconFlame width={18} height={18} />}
                  what={t('calories')}
                  before={avg(before, 'kcal') == null ? null : roundE(avg(before, 'kcal')!)}
                  after={roundE(average(week, 'kcal'))}
                  unit={eu()}
                />
                <ChangeRow icon={t('P')} what={t('protein')} before={avg(before, 'proteinG')} after={average(week, 'proteinG')} unit="g" />
                <ChangeRow icon={t('F')} what={t('fat')} before={avg(before, 'fatG')} after={average(week, 'fatG')} unit="g" />
                <ChangeRow icon={t('C')} what={t('carbs')} before={avg(before, 'carbsG')} after={average(week, 'carbsG')} unit="g" />
              </ul>
              {why && (
                <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm" data-testid="checkin-why">
                  {why}
                </p>
              )}
              <p className="mt-2 text-xs text-muted">
                {t('Based on: {tdee} {unit} expenditure · {kg} kg trend · {rate}/week', {
                  tdee: fmtE(basis.tdee),
                  kg: fmt1(basis.trendWeight),
                  rate: pct(settings.goalRatePctPerWeek),
                })}
              </p>
            </section>
            <section>
              <h3 className="mb-1 text-lg font-bold">{t('What’s next?')}</h3>
              <p className="text-[15px]">
                {t(
                  'Keep logging your food and weight. At the next weekly check-in the coach uses that data to review your program and keep your targets in line with your goal.',
                )}
              </p>
            </section>
            <div className="space-y-2">
              {targets && (
                <button
                  className="btn w-full !rounded-full !py-3 text-base"
                  onClick={() => {
                    declineCheckIn(todayISO())
                    showToast(t('Targets unchanged until the next check-in'))
                    close()
                  }}
                >
                  {t('Decline')}
                </button>
              )}
              <button
                className="btn btn-primary w-full !rounded-full !py-3 text-base"
                onClick={() => {
                  checkIn(todayISO())
                  showToast(`${t('Check-in complete')} · ${why ?? t('new daily targets active')}`)
                  close()
                }}
              >
                {t('Accept Program Changes')}
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">{t('Log a weight first so trend and expenditure can be calculated.')}</p>
        )}
      </div>
    </Sheet>
  )
}

export function Strategy() {
  const settings = useStore((s) => s.settings)
  const stored = useStore((s) => s.targets)
  const goals = useStore((s) => s.goals)
  const checkIns = useStore((s) => s.checkIns)
  const projection = useGoalProjection()
  const goalDate = projection ? projectionText(projection.projection) : null
  const targets = useTargets()
  const basis = useBasis()
  const { openSheet } = useUI.getState()
  const today = todayISO()
  const daysLeft = daysUntilCheckIn(stored?.setOn, today)
  const current = goals.at(-1)
  const type = goalTypeOf(current?.rate ?? 0)
  const kgWeek = current && basis ? (current.rate / 100) * basis.trendWeight : null

  return (
    <div className="min-h-dvh pb-28">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-4 pb-2 pt-4">
          <h1 className="flex-1 text-[28px] font-black tracking-tight">{t('STRATEGY')}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4">
        <CheckInRing daysLeft={daysLeft} />
        <div className="mt-2 flex justify-center gap-6">
          <button className="flex items-center gap-1.5 text-[15px]" onClick={() => openSheet('goal')}>
            <IconTarget width={20} height={20} className="text-carbs" />
            {t('Goal')}
          </button>
          <button className="flex items-center gap-1.5 text-[15px]" onClick={() => openSheet('checkin')}>
            <IconCalendar width={20} height={20} />
            {t('Check-In')}
          </button>
        </div>

        <h2 className="mb-3 mt-8 text-[22px] font-semibold">{t('Active')}</h2>
        <section className="rounded-2xl bg-surface p-4">
          <div className="text-lg font-semibold">{t('Coached Program')}</div>
          <div className="mb-3 text-sm text-muted">
            {stored ? `${formatDate(stored.setOn, 'short')} – ${t('Now')}` : t('No check-in yet – provisional targets')}
          </div>
          {targets ? (
            <ProgramBars days={distributeWeekly(targets, settings.program ? highDayOffsets(settings.program.highDays, settings.program.extraKcal) : UNIFORM)} />
          ) : (
            <p className="text-sm text-muted">{t('No data yet.')}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <PillButton onClick={() => openSheet('checkin')}>
              <IconPlus width={16} height={16} />
              {t('New Program')}
            </PillButton>
            <PillButton onClick={() => openSheet('program')}>
              <IconPencil width={15} height={15} />
              {t('Edit Program')}
            </PillButton>
          </div>
        </section>

        {current && (
          <section className="mt-3 rounded-2xl bg-surface p-4">
            <div className="text-lg font-semibold">{t(GOAL_LABEL[type])}</div>
            <div className="mb-3 text-sm text-muted">
              {formatDate(current.start, 'short')} – {t('Now')}
            </div>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <div>
                <div className="text-2xl font-semibold">
                  {current.goalWeight != null ? fmt1(current.goalWeight) : '–'}
                  <span className="text-sm font-normal"> kg</span>
                </div>
                <div className="text-xs text-muted">{t('Goal weight')}</div>
              </div>
              <div>
                <div className="text-2xl font-semibold">
                  {kgWeek != null ? `${kgWeek > 0 ? '+' : ''}${kgWeek.toLocaleString(locale(), { maximumFractionDigits: 2 })}` : '–'}
                  <span className="text-sm font-normal"> kg</span>
                </div>
                <div className="text-xs text-muted">{t('Rate / week')}</div>
              </div>
              <div>
                <div className="text-2xl font-semibold">{pct(current.rate)}</div>
                <div className="text-xs text-muted">{t('Rate / week')}</div>
              </div>
            </div>
            {goalDate && (
              <p className="mt-3 text-sm" data-testid="goal-date">
                {goalDate}
                {projection?.projection.status === 'on-track'
                  ? ` · ${tn(Math.ceil(projection.projection.weeks), '{n} week at this rate', '{n} weeks at this rate')}`
                  : ''}
              </p>
            )}
            <DietBreakRow />
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <PillButton onClick={() => openSheet('goal')}>
                <IconPlus width={16} height={16} />
                {t('New Goal')}
              </PillButton>
              <PillButton onClick={() => openSheet('goal')}>
                <IconPencil width={15} height={15} />
                {t('Edit Goal')}
              </PillButton>
            </div>
          </section>
        )}

        {!current && (
          <section className="mt-3 rounded-2xl bg-surface p-4">
            <div className="text-lg font-semibold">{t('No active goal')}</div>
            <p className="mb-3 text-sm text-muted">{t('Choose whether you want to lose, maintain or gain – this drives your daily targets.')}</p>
            <PillButton onClick={() => openSheet('goal')}>
              <IconPlus width={16} height={16} />
              {t('Set Goal')}
            </PillButton>
          </section>
        )}

        {checkIns.length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-[22px] font-semibold">{t('Check-In History')}</h2>
            <section className="divide-y divide-line rounded-2xl bg-surface">
              {[...checkIns]
                .reverse()
                .slice(0, 12)
                .map((c) => {
                  const e = explainCheckIn(c.before && c.prevBasis ? { kcal: c.before.kcal, ...c.prevBasis } : c.before, { kcal: c.after.kcal, ...c.basis })
                  return (
                    <div key={c.date} className="px-4 py-3.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-sm text-muted">{formatDate(c.date, 'medium')}</span>
                        <span className="text-lg font-semibold tabular-nums">
                          {c.before ? `${fmtE(c.before.kcal)} → ` : ''}
                          {fmtE(c.after.kcal)} {eu()}
                        </span>
                      </div>
                      <div className="text-xs text-muted">
                        {describeCheckIn(e)} · {t('{n} {unit} expenditure', { n: fmtE(c.basis.tdee) })} · {fmt1(c.basis.trendWeight)} kg
                      </div>
                    </div>
                  )
                })}
            </section>
          </>
        )}

        {goals.length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-[22px] font-semibold">{t('Goal History')}</h2>
            <section className="divide-y divide-line rounded-2xl bg-surface">
              {[...goals].reverse().map((g, i) => (
                <div key={`${g.start}-${i}`} className="flex items-center justify-between px-4 py-3.5">
                  <div>
                    <div className="text-sm text-muted">
                      {formatDate(g.start, 'medium')} – {g.end ? formatDate(g.end, 'medium') : t('Now')}
                    </div>
                    <div className="text-lg font-semibold tabular-nums">
                      {fmt1(g.startWeight)} kg{g.endWeight != null ? ` → ${fmt1(g.endWeight)} kg` : ''}
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm">
                    {t(TYPE_LABEL[goalTypeOf(g.rate)])}
                    {g.end ? <IconCheck width={16} height={16} /> : <span className="text-muted">{t('active')}</span>}
                  </span>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

/** Custom program (5.4): weekdays with extra calories; the other days give the same amount back. */
function WeekDistribution() {
  const program = useStore((s) => s.settings.program)
  const { updateSettings } = useStore.getState()
  const high = new Set(program?.highDays ?? [])
  const extra = program?.extraKcal ?? 300
  const set = (highDays: number[], extraKcal: number) =>
    updateSettings({ program: highDays.length && highDays.length < 7 && extraKcal > 0 ? { highDays: [...highDays].sort(), extraKcal } : undefined })
  const offsets = highDayOffsets([...high], extra)
  return (
    <section className="space-y-3" aria-label={t('Calorie distribution')}>
      <div className="flex items-baseline justify-between text-[15px]">
        <span>{t('Calorie distribution')}</span>
        <span className="text-xs text-muted">{program ? t('Higher days') : t('Same every day')}</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {weekdays().map((d, i) => (
          <button
            key={i}
            aria-pressed={high.has(i)}
            aria-label={formatDate(`2026-11-0${2 + i}`, 'dayName')}
            onClick={() => set(high.has(i) ? [...high].filter((x) => x !== i) : [...high, i], extra)}
            className={`rounded-xl py-2 text-sm font-medium ${high.has(i) ? 'bg-text text-bg' : 'bg-surface-2'}`}
          >
            {d}
          </button>
        ))}
      </div>
      {program && (
        <>
          <Slider
            label={t('Extra on higher days')}
            value={extra}
            min={50}
            max={800}
            step={50}
            onChange={(v) => set([...high], v)}
            display={
              <>
                +{fmtE(extra)} <span className="text-xs font-normal text-muted">{eu()}</span>
              </>
            }
            hint={t('Other days: {n} {unit} each. Protein and fat stay the same; carbs change.', { n: signed(roundE(offsets.find((o) => o < 0) ?? 0)) })}
          />
          <button className="text-xs text-muted underline underline-offset-4" onClick={() => updateSettings({ program: undefined })}>
            {t('Back to the same targets every day')}
          </button>
        </>
      )}
    </section>
  )
}

/** Diet break: a few weeks at maintenance, then the previous rate again (applied at the check-ins). */
function DietBreakRow() {
  const dietBreak = useStore((s) => s.settings.dietBreak)
  const rate = useStore((s) => s.settings.goalRatePctPerWeek)
  const [weeks, setWeeks] = useState(2)
  const { startDietBreak, endDietBreak } = useStore.getState()
  const { showToast } = useUI.getState()
  if (dietBreak) {
    return (
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-sm" data-testid="diet-break">
        <span>
          {t('Diet break until {date} – maintenance calories, then back to {rate}/week.', {
            date: formatDate(dietBreak.until, 'medium'),
            rate: pct(dietBreak.resumeRate),
          })}
        </span>
        <button
          className="shrink-0 underline underline-offset-4"
          onClick={() => {
            endDietBreak()
            showToast(t('Diet break ended – applies at the next check-in'))
          }}
        >
          {t('End')}
        </button>
      </div>
    )
  }
  if (rate === 0) return null
  return (
    <div className="mt-3 flex items-center gap-2 text-sm">
      <span className="flex-1 text-muted">{t('Diet break')}</span>
      <select className="field !w-auto !py-1" aria-label={t('Diet break length')} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
        {[1, 2, 3, 4].map((w) => (
          <option key={w} value={w}>
            {tn(w, '{n} week', '{n} weeks')}
          </option>
        ))}
      </select>
      <button
        className="btn !px-3 !py-1.5 text-sm"
        onClick={() => {
          startDietBreak(weeks, todayISO())
          showToast(t('Diet break planned – run the check-in to switch to maintenance'))
        }}
      >
        {t('Start')}
      </button>
    </div>
  )
}

/** Manual mode: calories, protein and fat as numbers; carbs fill the rest. Saved on each change. */
function ManualTargetsForm() {
  const m = useStore((s) => s.settings.manualTargets)!
  const basis = useBasis()
  const { updateSettings } = useStore.getState()
  const result = manualTargets(m, basis?.tdee)
  const field = (key: keyof typeof m, label: string, unit: string) => (
    <label className="block rounded-2xl bg-surface-2 p-3">
      <span className="text-xs text-muted">{label}</span>
      <span className="flex items-baseline gap-1">
        <input
          className="w-full bg-transparent text-2xl font-semibold tabular-nums outline-none"
          inputMode="numeric"
          aria-label={label}
          defaultValue={String(key === 'kcal' ? roundE(m.kcal) : m[key])}
          onBlur={(e) => {
            const v = parseNum(e.target.value)
            // Calories are typed in the chosen unit (kcal / kJ) and stored in kcal.
            if (v != null && v >= 0) updateSettings({ manualTargets: { ...m, [key]: key === 'kcal' ? Math.round(fromEnergy(v)) : v } })
          }}
        />
        <span className="text-sm text-muted">{unit}</span>
      </span>
    </label>
  )
  return (
    <section className="space-y-3" aria-label={t('Manual targets')}>
      <p className="text-sm text-muted">{t('Your own daily targets. Carbs fill the remaining calories. The check-in does not change them.')}</p>
      {field('kcal', t('Calories'), eu())}
      <div className="grid grid-cols-2 gap-3">
        {field('proteinG', t('Protein'), 'g')}
        {field('fatG', t('Fat'), 'g')}
      </div>
      <p className="text-sm tabular-nums" data-testid="manual-carbs">
        {t('Carbs: {n} g', { n: fmt0(result.carbsG) })}
        {basis ? ` · ${t('{n} {unit} vs. expenditure', { n: signed(roundE(result.deltaKcal)) })}` : ''}
      </p>
    </section>
  )
}
