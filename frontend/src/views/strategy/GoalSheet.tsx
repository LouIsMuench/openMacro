import { locale, t, type TKey } from '../../i18n'
import { type ComponentProps, useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { clampGoalRate, coachedTargetsFor, GOALS, goalTypeOf, type GoalType, openGoalIndex } from '../../lib/checkIn'
import { todayISO } from '../../lib/dates'
import { eu, fmtE, formatDate, parseNum, fmtW, fromW, isImperial, toW, wu } from '../../lib/format'
import { kgPerWeek, type Pace, paceOf, projectedEndDate, rateFromKgPerWeek, WEEKS_PER_MONTH, weightForBodyFat } from '../../lib/goalPlan'
import { bodyComposition } from '../../lib/insights'
import { WeightRuler } from '../../components/WeightRuler'
import { useBasis } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { undoable } from '../../store/undo'
import { Segmented } from '../../components/Segmented'
import { IconInfo } from '../../components/icons'
import { OptionTile } from '../../components/ui/OptionTile'
import { FieldLabel } from '../../components/ui/FieldLabel'
import { Notice } from '../../components/ui/Notice'
import { pct, Slider, TYPE_LABEL } from './shared'
import { DraftNumInput } from '../../components/Numpad'

const PACE_LABEL: Record<Pace, TKey> = {
  slower: 'Slower',
  moderate: 'Moderate (Recommended)',
  fast: 'Fast',
  caution: 'Faster (Use Caution)',
}

/**
 * A number field that shows the formatted value and only commits on Enter / leaving the field. After every commit the
 * field shows the stored value again (a rejected entry does not stay).
 */
function CommitField({
  shown,
  onCommit,
  ...rest
}: Omit<ComponentProps<typeof DraftNumInput>, 'initial' | 'onCommit'> & { shown: string; onCommit(v: string): void }) {
  const [commits, setCommits] = useState(0)
  return (
    <DraftNumInput
      {...rest}
      key={commits}
      initial={shown}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      onCommit={(v) => {
        onCommit(v)
        setCommits((n) => n + 1)
      }}
    />
  )
}

function RateField({ value, unit, onCommit, label }: { value: number; unit: string; onCommit(v: number): void; label: string }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is CommitField
    <label className="flex min-w-0 items-center gap-1 rounded-control border border-line px-3">
      <CommitField
        className="h-11 w-full min-w-0 bg-transparent text-body tabular-nums outline-none"
        aria-label={label}
        shown={value.toLocaleString(locale(), { maximumFractionDigits: 2 })}
        onCommit={(v) => {
          const n = parseNum(v)
          if (n != null && Number.isFinite(n)) onCommit(Math.abs(n))
        }}
      />
      <span className="shrink-0 text-label text-muted">{unit}</span>
    </label>
  )
}

/** A percentage field that keeps what was typed and reports it when the field is left. */
function PctField({ label, value, onCommit }: { label: string; value: string; onCommit(v: string): void }) {
  return (
    <div className="min-w-0">
      <FieldLabel text={label} />
      <label className="flex min-w-0 items-center gap-1 rounded-control border border-line px-3">
        <DraftNumInput
          className="h-11 w-full min-w-0 bg-transparent text-body tabular-nums outline-none"
          aria-label={label}
          placeholder="–"
          initial={value}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          onCommit={onCommit}
        />
        <span className="shrink-0 text-label text-muted">%</span>
      </label>
    </div>
  )
}

/** Goal sheet: new goal phase or edit the current one — target weight on a ruler, rate in % and kg, budget and end date. */
export function GoalSheet() {
  const sheet = useUI((s) => s.sheet)
  const open = sheet === 'goal'
  const goals = useStore((s) => s.goals)
  const settings = useStore((s) => s.settings)
  const days = useStore((s) => s.days)
  const basis = useBasis()
  const { startGoal, editGoal } = useStore.getState()
  const { openSheet } = useUI.getState()
  const current = goals.at(-1)
  const openGoal = openGoalIndex(goals) >= 0 // a goal that ended is shown as the starting point, but saving opens a new phase
  const [mode, setMode] = useState<'new' | 'edit'>('edit')
  const [type, setType] = useState<GoalType>('maintain')
  const [rate, setRate] = useState(0)
  const [goalWeight, setGoalWeight] = useState<number | null>(null)
  const [fatNow, setFatNow] = useState('')
  const [fatGoal, setFatGoal] = useState('')
  const trend = basis?.trendWeight ?? null
  const today = todayISO()

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form once when the sheet opens
  useEffect(() => {
    if (!open) return
    const r = current?.rate ?? settings.goalRatePctPerWeek
    setType(goalTypeOf(r))
    setRate(r)
    setGoalWeight(current?.goalWeight ?? null)
    setMode(openGoal ? 'edit' : 'new')
    const last = bodyComposition(days).at(-1)
    setFatNow(last ? String(last.pct) : '')
    setFatGoal('')
  }, [open])

  const sign = type === 'cut' ? -1 : 1
  const kgWeek = trend != null ? kgPerWeek(rate, trend) : null
  const budget = basis && coachedTargetsFor(basis, settings, type === 'maintain' ? 0 : rate).kcal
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
  // The weight at the wanted body fat, and when it would be reached at the chosen rate.
  const fatWeight = trend != null ? weightForBodyFat(trend, parseNum(fatNow) ?? Number.NaN, parseNum(fatGoal) ?? Number.NaN) : null
  const fatEnd = fatWeight != null && trend != null ? projectedEndDate(trend, fatWeight, rate, today) : null
  /** Only a committed body-fat field moves the target weight, so opening the fold-out leaves a saved goal alone. */
  const applyFat = (now: string, goal: string) => {
    if (trend == null) return
    const kg = weightForBodyFat(trend, parseNum(now) ?? Number.NaN, parseNum(goal) ?? Number.NaN)
    const shown = kg != null ? toW(kg)! : null
    if (shown != null && shown >= minShown && shown <= maxShown) pickWeight(kg!)
  }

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
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('Goal type')}>
          {(Object.keys(GOALS) as GoalType[]).map((g) => (
            <OptionTile key={g} selected={type === g} onClick={() => pickType(g)} title={t(TYPE_LABEL[g])} />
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
              {/* biome-ignore lint/a11y/noLabelWithoutControl: the input is CommitField */}
              <label className="mx-auto mt-2 flex w-36 items-baseline justify-center gap-1">
                <CommitField
                  className="h-11 w-20 bg-transparent text-center text-value font-bold tabular-nums outline-none"
                  aria-label={t('Goal weight')}
                  placeholder="–"
                  shown={goalWeight != null ? fmtW(goalWeight) : ''}
                  onCommit={(v) => {
                    const n = parseNum(v)
                    if (n != null && n >= minShown && n <= maxShown) pickShown(Math.round(n * 10) / 10)
                  }}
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
              {trend != null && (
                <details className="mt-3">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-label font-medium">{t('Set via body fat')}</summary>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <PctField
                        label={t('Body fat now')}
                        value={fatNow}
                        onCommit={(v) => {
                          setFatNow(v)
                          applyFat(v, fatGoal)
                        }}
                      />
                      <PctField
                        label={t('Target body fat')}
                        value={fatGoal}
                        onCommit={(v) => {
                          setFatGoal(v)
                          applyFat(fatNow, v)
                        }}
                      />
                    </div>
                    <p className="text-body tabular-nums" data-testid="goal-fat-result">
                      {fatWeight != null ? `${fmtW(fatWeight)} ${wu()}${fatEnd ? ` · ${formatDate(fatEnd, 'medium')}` : ''}` : '–'}
                    </p>
                    <Notice className="text-label">{t('Assumes your lean mass stays as it is, so only fat changes.')}</Notice>
                  </div>
                </details>
              )}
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
