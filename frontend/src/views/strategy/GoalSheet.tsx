import { locale, t, type TKey } from '../../i18n'
import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { clampGoalRate, GOALS, goalTypeOf, type GoalType } from '../../lib/checkIn'
import { computeCoachedTargets } from '../../lib/coachedProgram'
import { todayISO } from '../../lib/dates'
import { eu, fmtE, formatDate, parseNum, fmtW, fromW, isImperial, toW, wu } from '../../lib/format'
import { kgPerWeek, type Pace, paceOf, projectedEndDate, rateFromKgPerWeek, WEEKS_PER_MONTH } from '../../lib/goalPlan'
import { WeightRuler } from '../../components/WeightRuler'
import { useBasis } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { undoable } from '../../store/undo'
import { Segmented } from '../../components/Segmented'
import { IconInfo } from '../../components/icons'
import { pct, Slider, TYPE_LABEL } from './shared'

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
    <label className="flex min-w-0 items-baseline gap-1 rounded-control border border-line px-3 py-2.5">
      <input
        className="w-full min-w-0 bg-transparent text-body tabular-nums outline-none"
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
      <span className="shrink-0 text-label text-muted">{unit}</span>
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
  const { openSheet } = useUI.getState()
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
  // Ruler and field work in the chosen unit; the goal is stored in kg (2 decimals, so 180.4 lb shows 180.4 again).
  const shownWeight = (kg: number) => Math.round(toW(kg)! * 10) / 10
  const pickShown = (v: number) => pickWeight(Math.round(fromW(v) * 100) / 100)
  const [minShown, maxShown] = isImperial() ? [66, 550] : [30, 250]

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
    undoable(mode === 'new' ? t('New goal started') : t('Goal saved'), () => (mode === 'new' ? startGoal(patch, today) : editGoal(patch)))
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
            <button key={g} onClick={() => pickType(g)} className={`rounded-card py-3 text-body font-medium ${type === g ? 'chip-selected' : 'bg-surface-2'}`}>
              {t(TYPE_LABEL[g])}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-card bg-surface-2 p-3.5">
            <div className="text-body font-bold tabular-nums" data-testid="goal-budget">
              {budget != null ? `${fmtE(budget)} ${eu()}` : '–'}
            </div>
            <div className="text-label text-muted">{t('initial daily budget')}</div>
          </div>
          <div className="rounded-card bg-surface-2 p-3.5">
            <div className="text-body font-bold" data-testid="goal-end">
              {end ? formatDate(end, 'medium') : '–'}
            </div>
            <div className="text-label text-muted">{t('projected end date')}</div>
          </div>
        </div>

        {type !== 'maintain' && (
          <>
            <section>
              <h3 className="text-section font-bold">{t('What is your target weight?')}</h3>
              <label className="mx-auto mt-2 flex w-36 items-baseline justify-center gap-1">
                <input
                  className="w-20 bg-transparent text-center text-value font-bold tabular-nums outline-none"
                  inputMode="decimal"
                  aria-label={t('Goal weight')}
                  placeholder="–"
                  value={weightText ?? (goalWeight != null ? fmtW(goalWeight) : '')}
                  onFocus={(e) => {
                    setWeightText(e.target.value)
                    e.target.select()
                  }}
                  onChange={(e) => setWeightText(e.target.value)}
                  onBlur={() => {
                    const n = weightText == null ? null : parseNum(weightText)
                    if (n != null && n >= minShown && n <= maxShown) pickShown(Math.round(n * 10) / 10)
                    setWeightText(null)
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
                <span className="text-muted">{wu()}</span>
              </label>
              <WeightRuler
                value={shownWeight(rulerValue)}
                current={trend == null ? null : shownWeight(trend)}
                onChange={pickShown}
                label={t('Target weight')}
                unit={wu()}
              />
            </section>

            <section className="space-y-3">
              <h3 className="text-section font-bold">{t('What is your target goal rate?')}</h3>
              <div className="flex justify-center">
                <span className="flex items-center gap-1.5 rounded-control bg-surface-2 px-3 py-1.5 text-label text-text" data-testid="goal-pace">
                  {paceOf(rate) === 'caution' && <IconInfo width={16} height={16} />}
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
                    <span className="text-label font-normal text-muted"> {t('/week')}</span>
                  </>
                }
              />
              {kgWeek != null && (
                <div className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 text-body">
                  {periods.map(([f, label]) => (
                    <div key={f} className="contents">
                      <span className="text-muted">{sign < 0 ? '−' : '+'}</span>
                      <RateField
                        value={Math.round(Math.abs(toW(kgWeek)!) * f * 100) / 100}
                        unit={wu()}
                        label={`${wu()} ${label}`}
                        onCommit={(v) => setKgAbs(fromW(v) / f)}
                      />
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

        <button className="btn btn-primary w-full !py-3 text-body" onClick={save}>
          {mode === 'new' ? t('Start goal') : t('Save')}
        </button>
      </div>
    </Sheet>
  )
}
