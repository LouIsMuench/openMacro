import { locale } from '../i18n'
import { useEffect, useState, type ReactNode } from 'react'
import { IconCalendar, IconCheck, IconPencil, IconPlus, IconTarget } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { clampGoalRate, GOALS, goalTypeOf, type GoalType } from '../lib/checkIn'
import { describeCheckIn, explainCheckIn } from '../lib/coaching'
import { computeCoachedTargets } from '../lib/coachedProgram'
import { todayISO } from '../lib/dates'
import { fmt0, fmt1, formatDate, parseNum } from '../lib/format'
import { daysUntilCheckIn } from '../lib/insights'
import { projectionText, useBasis, useGoalProjection, useTargets } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Segmented } from '../components/Segmented'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const GOAL_LABEL: Record<GoalType, string> = { cut: 'Weight Loss Goal', maintain: 'Maintenance Goal', bulk: 'Weight Gain Goal' }
const TYPE_LABEL: Record<GoalType, string> = { cut: 'Lose', maintain: 'Maintain', bulk: 'Gain' }
const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString(locale(), { maximumFractionDigits: 2 })} %`

function CheckInRing({ daysLeft }: { daysLeft: number }) {
  const r = 92, c = 2 * Math.PI * r
  const frac = (7 - daysLeft) / 7
  return (
    <div className="relative mx-auto h-[220px] w-[220px]">
      <svg width="220" height="220" viewBox="0 0 220 220" className="-rotate-90">
        <circle cx="110" cy="110" r={r} fill="none" stroke="var(--color-surface-3)" strokeWidth="8" />
        <circle cx="110" cy="110" r={r} fill="none" stroke="var(--color-carbs)" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${c * Math.max(0.02, frac)} ${c}`} />
        <circle cx="110" cy="110" r={r - 14} fill="none" stroke="var(--color-text)" strokeWidth="5" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {daysLeft > 0 ? (
          <>
            <div className="text-[34px] font-black leading-none">{daysLeft} {daysLeft === 1 ? 'DAY' : 'DAYS'}</div>
            <div className="mt-1 text-sm">until check-in</div>
          </>
        ) : (
          <><div className="text-[26px] font-black leading-none">CHECK-IN</div><div className="mt-1 text-sm">is due</div></>
        )}
      </div>
    </div>
  )
}

function ProgramBars({ kcal, p, f, c }: { kcal: number; p: number; f: number; c: number }) {
  const total = Math.max(1, 4 * p + 9 * f + 4 * c)
  const h = (k: number) => `${Math.max(16, (k / total) * 190)}px`
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {WEEKDAYS.map((d, i) => (
        <div key={i} className="flex flex-col items-stretch gap-1 text-center text-[11px] font-semibold text-bg">
          <span className="mx-auto rounded-full bg-kcal px-1.5 py-0.5 tabular-nums">{Math.round(kcal)}</span>
          <span className="grid place-items-center rounded-md bg-protein" style={{ height: h(4 * p) }}>{p} P</span>
          <span className="grid place-items-center rounded-md bg-fat" style={{ height: h(9 * f) }}>{f} F</span>
          <span className="grid place-items-center rounded-md bg-carbs" style={{ height: h(4 * c) }}>{c} C</span>
          <span className="mt-1 text-sm font-medium text-text">{d}</span>
        </div>
      ))}
    </div>
  )
}

function PillButton({ children, onClick }: { children: ReactNode; onClick(): void }) {
  return <button onClick={onClick} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-3.5 py-2 text-sm active:bg-surface-3">{children}</button>
}

function Slider({ label, value, display, min, max, step, onChange, hint }: {
  label: string; value: number; display: ReactNode; min: number; max: number; step: number; onChange(v: number): void; hint?: string
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between text-[15px]"><span>{label}</span><span className="font-semibold tabular-nums">{display}</span></div>
      <input type="range" className="w-full accent-[var(--color-carbs)]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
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
    showToast(mode === 'new' ? 'New goal started' : 'Goal saved')
    openSheet(null)
  }

  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={mode === 'new' ? 'New Goal' : 'Edit Goal'} size="auto">
      <div className="space-y-5 p-5">
        {current && (
          <Segmented label="Goal" className="mx-auto" value={mode} onChange={setMode} options={[['edit', 'Edit current'], ['new', 'New goal']]} />
        )}
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(GOALS) as GoalType[]).map((g) => (
            <button key={g} onClick={() => { setType(g); setRate(GOALS[g].default) }}
              className={`rounded-2xl py-3 text-[15px] font-medium ${type === g ? 'bg-text text-bg' : 'bg-surface-2'}`}>{TYPE_LABEL[g]}</button>
          ))}
        </div>
        {type !== 'maintain' && (
          <>
            <Slider label="Rate" value={rate} min={GOALS[type].min} max={GOALS[type].max} step={GOALS[type].step}
              onChange={(v) => setRate(clampGoalRate(type, v))}
              display={<>{pct(rate)}<span className="text-xs font-normal text-muted"> /week</span></>}
              hint={kgWeek != null ? `≈ ${kgWeek > 0 ? '+' : ''}${fmt1(kgWeek)} kg per week` : undefined} />
            <label className="block rounded-2xl bg-surface-2 p-4">
              <span className="text-sm text-muted">Goal weight</span>
              <div className="flex items-baseline gap-2">
                <input className="w-full bg-transparent text-3xl font-semibold tabular-nums outline-none" inputMode="decimal" placeholder="–"
                  value={goalWeight} onChange={(e) => setGoalWeight(e.target.value)} />
                <span className="text-muted">kg</span>
              </div>
              {weeksToGoal != null && weeksToGoal > 0 && (
                <span className="text-xs text-muted">≈ {Math.ceil(weeksToGoal)} weeks at this rate</span>
              )}
            </label>
          </>
        )}
        <button className="btn btn-primary w-full !rounded-full !py-3 text-base" onClick={save}>
          {mode === 'new' ? 'Start goal' : 'Save'}
        </button>
      </div>
    </Sheet>
  )
}

/** Program sheet: protein / fat preferences of the coached program. */
export function ProgramSheet() {
  const open = useUI((s) => s.sheet === 'program')
  const settings = useStore((s) => s.settings)
  const { updateSettings } = useStore.getState()
  const { openSheet } = useUI.getState()
  return (
    <Sheet open={open} onClose={() => openSheet(null)} title="Program" size="auto">
      <div className="space-y-6 p-5">
        <p className="text-sm text-muted">Coached program – same targets on all 7 days. Changes apply at the next check-in.</p>
        <Slider label="Protein" value={settings.proteinGPerKg} min={1.2} max={3.3} step={0.1}
          onChange={(v) => updateSettings({ proteinGPerKg: Math.round(v * 10) / 10 })}
          display={<>{settings.proteinGPerKg.toLocaleString(locale())} <span className="text-xs font-normal text-muted">g/kg Trend</span></>} hint="Default 2.2 g/kg" />
        <Slider label="Fat share" value={settings.fatCalorieShare} min={0.15} max={0.45} step={0.01}
          onChange={(v) => updateSettings({ fatCalorieShare: Math.round(v * 100) / 100 })}
          display={<>{Math.round(settings.fatCalorieShare * 100)} <span className="text-xs font-normal text-muted">% of kcal</span></>}
          hint="At least 0.7 g/kg. Remainder → carbs." />
        <button className="btn btn-primary w-full !rounded-full !py-3 text-base" onClick={() => openSheet('checkin')}>Continue to check-in</button>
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
  const next = basis && computeCoachedTargets({
    currentBaseTdee: basis.tdee, currentTrendWeight: basis.trendWeight, goalRatePctPerWeek: settings.goalRatePctPerWeek,
    proteinGPerKg: settings.proteinGPerKg, fatCalorieShare: settings.fatCalorieShare,
  })
  const why = next && basis ? describeCheckIn(explainCheckIn(
    targets ? { kcal: targets.kcal, tdee: targets.basisTdee, trendWeight: targets.basisTrendWeight, goalRate: targets.basisGoalRate } : null,
    { kcal: next.kcal, tdee: basis.tdee, trendWeight: basis.trendWeight, goalRate: settings.goalRatePctPerWeek },
  )) : null
  const rows = [['kcal', 'kcal', 'text-kcal'], ['Protein', 'proteinG', 'text-protein'], ['Fat', 'fatG', 'text-fat'], ['Carbs', 'carbsG', 'text-carbs']] as const
  return (
    <Sheet open={open} onClose={() => openSheet(null)} title="Check-In" size="auto">
      <div className="space-y-4 p-5">
        {basis && next ? (
          <>
            <p className="text-center text-sm text-muted">Based on: {fmt0(basis.tdee)} kcal expenditure · {fmt1(basis.trendWeight)} kg trend · {pct(settings.goalRatePctPerWeek)}/week</p>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-2 rounded-2xl bg-surface-2 p-4 text-[15px] tabular-nums">
              <span /><span className="text-xs text-muted">Current</span><span className="text-xs text-muted">New</span>
              {rows.map(([label, key, color]) => (
                <div key={key} className="contents">
                  <span className={color}>{label}</span>
                  <span className="text-right text-muted">{targets ? fmt0(targets[key]) : '–'}</span>
                  <span className="text-right font-semibold">{fmt0(next[key])}</span>
                </div>
              ))}
            </div>
            {why && <p className="text-center text-sm" data-testid="checkin-why">{why}</p>}
            <button className="btn btn-primary w-full !rounded-full !py-3 text-base" onClick={() => { checkIn(todayISO()); showToast(`Check-in complete · ${why ?? 'new daily targets active'}`); openSheet(null) }}>
              Run check-in
            </button>
          </>
        ) : (
          <p className="text-sm text-muted">Log a weight first so trend and expenditure can be calculated.</p>
        )}
      </div>
    </Sheet>
  )
}

export function Strategy() {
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
          <h1 className="flex-1 text-[28px] font-black tracking-tight">STRATEGY</h1>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4">
        <CheckInRing daysLeft={daysLeft} />
        <div className="mt-2 flex justify-center gap-6">
          <button className="flex items-center gap-1.5 text-[15px]" onClick={() => openSheet('goal')}><IconTarget width={20} height={20} className="text-carbs" />Goal</button>
          <button className="flex items-center gap-1.5 text-[15px]" onClick={() => openSheet('checkin')}><IconCalendar width={20} height={20} />Check-In</button>
        </div>

        <h2 className="mb-3 mt-8 text-[22px] font-semibold">Active</h2>
        <section className="rounded-2xl bg-surface p-4">
          <div className="text-lg font-semibold">Coached Program</div>
          <div className="mb-3 text-sm text-muted">{stored ? `${formatDate(stored.setOn, 'short')} – Now` : 'No check-in yet – provisional targets'}</div>
          {targets ? <ProgramBars kcal={targets.kcal} p={targets.proteinG} f={targets.fatG} c={targets.carbsG} /> : <p className="text-sm text-muted">No data yet.</p>}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <PillButton onClick={() => openSheet('checkin')}><IconPlus width={16} height={16} />New Program</PillButton>
            <PillButton onClick={() => openSheet('program')}><IconPencil width={15} height={15} />Edit Program</PillButton>
          </div>
        </section>

        {current && (
          <section className="mt-3 rounded-2xl bg-surface p-4">
            <div className="text-lg font-semibold">{GOAL_LABEL[type]}</div>
            <div className="mb-3 text-sm text-muted">{formatDate(current.start, 'short')} – Now</div>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <div><div className="text-2xl font-semibold">{current.goalWeight != null ? fmt1(current.goalWeight) : '–'}<span className="text-sm font-normal"> kg</span></div><div className="text-xs text-muted">Goal weight</div></div>
              <div><div className="text-2xl font-semibold">{kgWeek != null ? `${kgWeek > 0 ? '+' : ''}${kgWeek.toLocaleString(locale(), { maximumFractionDigits: 2 })}` : '–'}<span className="text-sm font-normal"> kg</span></div><div className="text-xs text-muted">Rate / week</div></div>
              <div><div className="text-2xl font-semibold">{pct(current.rate)}</div><div className="text-xs text-muted">Rate / week</div></div>
            </div>
            {goalDate && <p className="mt-3 text-sm" data-testid="goal-date">{goalDate}{projection?.projection.status === 'on-track' ? ` · ${Math.ceil(projection.projection.weeks)} weeks at this rate` : ''}</p>}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <PillButton onClick={() => openSheet('goal')}><IconPlus width={16} height={16} />New Goal</PillButton>
              <PillButton onClick={() => openSheet('goal')}><IconPencil width={15} height={15} />Edit Goal</PillButton>
            </div>
          </section>
        )}

        {!current && (
          <section className="mt-3 rounded-2xl bg-surface p-4">
            <div className="text-lg font-semibold">No active goal</div>
            <p className="mb-3 text-sm text-muted">Choose whether you want to lose, maintain or gain – this drives your daily targets.</p>
            <PillButton onClick={() => openSheet('goal')}><IconPlus width={16} height={16} />Set Goal</PillButton>
          </section>
        )}

        {checkIns.length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-[22px] font-semibold">Check-In History</h2>
            <section className="divide-y divide-line rounded-2xl bg-surface">
              {[...checkIns].reverse().slice(0, 12).map((c) => {
                const e = explainCheckIn(c.before && c.prevBasis ? { kcal: c.before.kcal, ...c.prevBasis } : c.before, { kcal: c.after.kcal, ...c.basis })
                return (
                  <div key={c.date} className="px-4 py-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm text-muted">{formatDate(c.date, 'medium')}</span>
                      <span className="text-lg font-semibold tabular-nums">{c.before ? `${fmt0(c.before.kcal)} → ` : ''}{fmt0(c.after.kcal)} kcal</span>
                    </div>
                    <div className="text-xs text-muted">{describeCheckIn(e)} · {fmt0(c.basis.tdee)} kcal expenditure · {fmt1(c.basis.trendWeight)} kg</div>
                  </div>
                )
              })}
            </section>
          </>
        )}

        {goals.length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-[22px] font-semibold">Goal History</h2>
            <section className="divide-y divide-line rounded-2xl bg-surface">
              {[...goals].reverse().map((g, i) => (
                <div key={`${g.start}-${i}`} className="flex items-center justify-between px-4 py-3.5">
                  <div>
                    <div className="text-sm text-muted">{formatDate(g.start, 'medium')} – {g.end ? formatDate(g.end, 'medium') : 'Now'}</div>
                    <div className="text-lg font-semibold tabular-nums">
                      {fmt1(g.startWeight)} kg{g.endWeight != null ? ` → ${fmt1(g.endWeight)} kg` : ''}
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm">
                    {TYPE_LABEL[goalTypeOf(g.rate)]}
                    {g.end ? <IconCheck width={16} height={16} /> : <span className="text-muted">active</span>}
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
