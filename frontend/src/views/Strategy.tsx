import { locale, t, tn, type TKey } from '../i18n'
import { useEffect, useState, type ReactNode } from 'react'
import { IconCalendar, IconCheck, IconPencil, IconPlus, IconTarget } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { clampGoalRate, GOALS, goalTypeOf, type GoalType } from '../lib/checkIn'
import { describeCheckIn, explainCheckIn } from '../lib/coaching'
import { computeCoachedTargets, manualTargets, minFatShare } from '../lib/coachedProgram'
import { todayISO } from '../lib/dates'
import { eu, fmt0, fmt1, fmtE, formatDate, fromEnergy, parseNum, roundE, signed } from '../lib/format'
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
            <span className="mx-auto rounded-full bg-kcal px-1.5 py-0.5 tabular-nums">{roundE(kcal)}</span>
            <span className="grid place-items-center rounded-md bg-protein" style={{ height: h(4 * p) }}>
              {p} {t('P')}
            </span>
            <span className="grid place-items-center rounded-md bg-fat" style={{ height: h(9 * f) }}>
              {f} {t('F')}
            </span>
            <span className="grid place-items-center rounded-md bg-carbs" style={{ height: h(4 * c) }}>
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

/** Goal sheet: new goal phase or edit the current one. */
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
  const [goalWeight, setGoalWeight] = useState('')

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form once when the sheet opens
  useEffect(() => {
    if (!open) return
    const r = current?.rate ?? settings.goalRatePctPerWeek
    setType(goalTypeOf(r))
    setRate(r)
    setGoalWeight(current?.goalWeight != null ? String(current.goalWeight) : '')
    setMode(current ? 'edit' : 'new')
  }, [open])

  const kgWeek = basis ? (rate / 100) * basis.trendWeight : null
  const gw = parseNum(goalWeight)
  const weeksToGoal = gw != null && basis && kgWeek ? (gw - basis.trendWeight) / kgWeek : null

  const save = () => {
    const patch = { rate, goalWeight: type === 'maintain' ? null : gw }
    if (mode === 'new') startGoal(patch, todayISO())
    else editGoal(patch)
    showToast(mode === 'new' ? t('New goal started') : t('Goal saved'))
    openSheet(null)
  }

  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={mode === 'new' ? t('New Goal') : t('Edit Goal')} size="auto">
      <div className="space-y-5 p-5">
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
              onClick={() => {
                setType(g)
                setRate(GOALS[g].default)
              }}
              className={`rounded-2xl py-3 text-[15px] font-medium ${type === g ? 'bg-text text-bg' : 'bg-surface-2'}`}
            >
              {t(TYPE_LABEL[g])}
            </button>
          ))}
        </div>
        {type !== 'maintain' && (
          <>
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
              hint={kgWeek != null ? t('≈ {kg} kg per week', { kg: `${kgWeek > 0 ? '+' : ''}${fmt1(kgWeek)}` }) : undefined}
            />
            <label className="block rounded-2xl bg-surface-2 p-4">
              <span className="text-sm text-muted">{t('Goal weight')}</span>
              <div className="flex items-baseline gap-2">
                <input
                  className="w-full bg-transparent text-3xl font-semibold tabular-nums outline-none"
                  inputMode="decimal"
                  placeholder="–"
                  value={goalWeight}
                  onChange={(e) => setGoalWeight(e.target.value)}
                />
                <span className="text-muted">kg</span>
              </div>
              {weeksToGoal != null && weeksToGoal > 0 && (
                <span className="text-xs text-muted">{t('≈ {n} weeks at this rate', { n: Math.ceil(weeksToGoal) })}</span>
              )}
            </label>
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

/** Weekly check-in: current vs. new targets from the latest expenditure & trend weight. */
export function CheckInSheet() {
  const open = useUI((s) => s.sheet === 'checkin')
  const settings = useStore((s) => s.settings)
  const targets = useStore((s) => s.targets)
  const basis = useBasis()
  const { checkIn } = useStore.getState()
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
  const rows = [
    [eu(), 'kcal', 'text-kcal'],
    [t('Protein'), 'proteinG', 'text-protein'],
    [t('Fat'), 'fatG', 'text-fat'],
    [t('Carbs'), 'carbsG', 'text-carbs'],
  ] as const
  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={t('Check-In')} size="auto">
      <div className="space-y-4 p-5">
        {settings.manualTargets && (
          <p className="rounded-xl bg-surface-2 p-3 text-sm" data-testid="manual-note">
            {t('You use manual targets – the check-in shows what the coach would suggest, but your targets stay as they are until you switch back to Coached.')}
          </p>
        )}
        {basis && next ? (
          <>
            <p className="text-center text-sm text-muted">
              {t('Based on: {tdee} {unit} expenditure · {kg} kg trend · {rate}/week', {
                tdee: fmtE(basis.tdee),
                kg: fmt1(basis.trendWeight),
                rate: pct(settings.goalRatePctPerWeek),
              })}
            </p>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-2 rounded-2xl bg-surface-2 p-4 text-[15px] tabular-nums">
              <span />
              <span className="text-xs text-muted">{t('Current')}</span>
              <span className="text-xs text-muted">{t('New')}</span>
              {rows.map(([label, key, color]) => (
                <div key={key} className="contents">
                  <span className={color}>{label}</span>
                  <span className="text-right text-muted">{targets ? (key === 'kcal' ? fmtE(targets[key]) : fmt0(targets[key])) : '–'}</span>
                  <span className="text-right font-semibold">{key === 'kcal' ? fmtE(next[key]) : fmt0(next[key])}</span>
                </div>
              ))}
            </div>
            {why && (
              <p className="text-center text-sm" data-testid="checkin-why">
                {why}
              </p>
            )}
            <button
              className="btn btn-primary w-full !rounded-full !py-3 text-base"
              onClick={() => {
                checkIn(todayISO())
                showToast(`${t('Check-in complete')} · ${why ?? t('new daily targets active')}`)
                openSheet(null)
              }}
            >
              {t('Run check-in')}
            </button>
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
                {projection?.projection.status === 'on-track' ? ` · ${t('{n} weeks at this rate', { n: Math.ceil(projection.projection.weeks) })}` : ''}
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
