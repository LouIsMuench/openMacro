import { useEffect, useState } from 'react'
import { locale, t } from '../../i18n'
import { ConfirmSheet } from '../../components/ConfirmSheet'
import { Sheet } from '../../components/Sheet'
import { coachedTargetsFor } from '../../lib/checkIn'
import { manualTargets, minFatShare } from '../../lib/coachedProgram'
import { eu, fmt0, fmtE, fromEnergy, parseNum, roundE, signed, perW } from '../../lib/format'
import type { Settings } from '../../lib/appState'
import { useBasis, useTargets } from '../../store/selectors'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { Segmented } from '../../components/Segmented'
import { highDayOffsets } from '../../lib/program'
import { setPendingProgram, Slider, weekdays } from './shared'
import { NumInput } from '../../components/Numpad'

type Program = Settings['program']
type Manual = NonNullable<Settings['manualTargets']>
interface Draft {
  mode: 'coached' | 'manual'
  proteinGPerKg: number
  fatCalorieShare: number
  program: Program
  manual: { kcal: string; proteinG: string; fatG: string }
}

/**
 * Program sheet ([P-06]): protein and fat preferences, higher-calorie days, or own (manual) targets. Everything is a
 * draft until confirmed: "Apply and review check-in" hands the coached preferences to the check-in, which writes them
 * with its own confirmation; manual targets have "Save" (with undo). Closing with changes asks first.
 */
export function ProgramSheet() {
  const open = useUI((s) => s.sheet === 'program')
  const settings = useStore((s) => s.settings)
  const targets = useTargets()
  const basis = useBasis()
  const { openSheet } = useUI.getState()
  const fromSettings = (): Draft => ({
    mode: settings.manualTargets ? 'manual' : 'coached',
    proteinGPerKg: settings.proteinGPerKg,
    fatCalorieShare: settings.fatCalorieShare,
    program: settings.program,
    manual: {
      kcal: String(roundE(settings.manualTargets?.kcal ?? targets?.kcal ?? 2000)),
      proteinG: String(settings.manualTargets?.proteinG ?? targets?.proteinG ?? 150),
      fatG: String(settings.manualTargets?.fatG ?? targets?.fatG ?? 65),
    },
  })
  const [draft, setDraft] = useState<Draft>(fromSettings)
  const [start, setStart] = useState('')
  const [confirm, setConfirm] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: a fresh draft each time the sheet opens
  useEffect(() => {
    if (!open) return
    const d = fromSettings()
    setDraft(d)
    setStart(JSON.stringify(d))
  }, [open])
  const dirty = JSON.stringify(draft) !== start
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const close = () => openSheet(null)

  // The share below which 0.7 g/kg wins anyway (based on the calories the coach would set now).
  const coachedKcal = basis ? coachedTargetsFor(basis, settings, settings.goalRatePctPerWeek).kcal : 0
  const fatMin = basis ? minFatShare(basis.trendWeight, coachedKcal) : 0.15
  const manual: Manual | null = (() => {
    const kcal = parseNum(draft.manual.kcal)
    const p = parseNum(draft.manual.proteinG)
    const f = parseNum(draft.manual.fatG)
    return kcal != null && p != null && f != null && kcal >= 0 && p >= 0 && f >= 0 ? { kcal: Math.round(fromEnergy(kcal)), proteinG: p, fatG: f } : null
  })()

  const applyCoached = () => {
    const prefs: Partial<Settings> = {
      proteinGPerKg: draft.proteinGPerKg,
      fatCalorieShare: Math.max(fatMin, draft.fatCalorieShare),
      program: draft.program,
      manualTargets: undefined,
    }
    // Without a basis the check-in has nothing to apply (it asks for a weight first): save the preferences right away.
    if (basis) setPendingProgram(prefs)
    else undoable(t('Saved'), () => useStore.getState().updateSettings(prefs))
    openSheet('checkin')
  }
  const saveManual = () => {
    if (!manual) return
    undoable(t('Manual targets saved'), () => useStore.getState().updateSettings({ manualTargets: manual }))
    close()
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('Program')}
      size="auto"
      beforeClose={() => {
        if (!dirty) return true
        setConfirm(true)
        return false
      }}
      footer={
        <div className="px-4 py-3">
          {draft.mode === 'manual' ? (
            <button className="btn btn-primary w-full" disabled={!manual} onClick={saveManual}>
              {t('Save')}
            </button>
          ) : (
            <button className="btn btn-primary w-full" onClick={applyCoached}>
              {t('Apply and review check-in')}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6 px-4 pb-4 pt-1">
        <Segmented
          label={t('Targets')}
          className="mx-auto"
          value={draft.mode}
          onChange={(mode) => patch({ mode })}
          options={[
            ['coached', t('Coached')],
            ['manual', t('Manual')],
          ]}
        />
        {draft.mode === 'manual' ? (
          <ManualTargetsForm value={draft.manual} onChange={(m) => patch({ manual: m })} result={manual} />
        ) : (
          <>
            <p className="text-label text-muted">
              {draft.program
                ? t('Custom program – more calories on some days, the same weekly total. Changes apply at the next check-in.')
                : t('Coached program – same targets on all 7 days. Changes apply at the next check-in.')}
            </p>
            <WeekDistribution program={draft.program} onChange={(program) => patch({ program })} />
            <Slider
              label={t('Protein')}
              value={draft.proteinGPerKg}
              min={1.2}
              max={3.3}
              step={0.1}
              onChange={(v) => patch({ proteinGPerKg: Math.round(v * 10) / 10 })}
              display={
                <>
                  {perWText(draft.proteinGPerKg)} <span className="text-label font-normal text-muted">{t('g/{wu} trend')}</span>
                </>
              }
              hint={t('Default {n} g/{wu}', { n: perWText(2.2) })}
            />
            <Slider
              label={t('Fat share')}
              value={Math.max(draft.fatCalorieShare, fatMin)}
              min={fatMin}
              max={0.45}
              step={0.01}
              onChange={(v) => patch({ fatCalorieShare: Math.max(fatMin, Math.round(v * 100) / 100) })}
              display={
                <>
                  {Math.round(Math.max(draft.fatCalorieShare, fatMin) * 100)} <span className="text-label font-normal text-muted">{t('% of kcal')}</span>
                </>
              }
              hint={
                fatMin > 0.15
                  ? t('At least {n} % here: below that, the minimum of {min} g/{wu} ({g} g) applies anyway. Remainder → carbs.', {
                      n: Math.round(fatMin * 100),
                      min: perWText(0.7),
                      g: fmt0(0.7 * (basis?.trendWeight ?? 0)),
                    })
                  : t('At least {min} g/{wu}. Remainder → carbs.', { min: perWText(0.7) })
              }
            />
          </>
        )}
      </div>
      <ConfirmSheet
        open={confirm}
        title={t('Discard changes?')}
        confirmLabel={t('Discard')}
        cancelLabel={t('Keep editing')}
        safe="cancel"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          setStart(JSON.stringify(draft))
          close()
        }}
      />
    </Sheet>
  )
}

/** Custom program (5.4): weekdays with extra calories; the other days give the same amount back. */
function WeekDistribution({ program, onChange }: { program: Program; onChange(p: Program): void }) {
  const high = new Set(program?.highDays ?? [])
  const extra = program?.extraKcal ?? 300
  const set = (highDays: number[], extraKcal: number) =>
    onChange(highDays.length && highDays.length < 7 && extraKcal > 0 ? { highDays: [...highDays].sort(), extraKcal } : undefined)
  const offsets = highDayOffsets([...high], extra)
  const names = weekdays('dayName')
  return (
    <section className="space-y-3" aria-label={t('Calorie distribution')}>
      <div className="flex items-baseline justify-between text-body">
        <span>{t('Calorie distribution')}</span>
        <span className="text-label text-muted">{program ? t('Higher days') : t('Same every day')}</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {weekdays().map((d, i) => (
          <button
            key={i}
            aria-pressed={high.has(i)}
            aria-label={names[i]}
            onClick={() => set(high.has(i) ? [...high].filter((x) => x !== i) : [...high, i], extra)}
            className={`h-11 rounded-control text-body font-medium ${high.has(i) ? 'chip-selected' : 'bg-surface-2'}`}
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
                +{fmtE(extra)} <span className="text-label font-normal text-muted">{eu()}</span>
              </>
            }
            hint={t('Other days: {n} {unit} each. Protein and fat stay the same; carbs change.', { n: signed(roundE(offsets.find((o) => o < 0) ?? 0)) })}
          />
          <button className="btn-text -ml-3" onClick={() => onChange(undefined)}>
            {t('Back to the same targets every day')}
          </button>
        </>
      )}
    </section>
  )
}

/** Manual mode: calories, protein and fat as numbers; carbs fill the rest. Saved with "Save". */
function ManualTargetsForm({ value, onChange, result }: { value: Draft['manual']; onChange(v: Draft['manual']): void; result: Manual | null }) {
  const basis = useBasis()
  const computed = result ? manualTargets(result, basis?.tdee) : null
  const field = (key: keyof Draft['manual'], label: string, unit: string) => (
    <label className="block">
      <span className="mb-1 block text-label text-muted">{label}</span>
      <NumInput
        className="field tabular-nums"
        integer
        aria-label={label}
        label={label}
        unit={unit}
        value={value[key]}
        onChange={(v) => onChange({ ...value, [key]: v })}
      />
    </label>
  )
  return (
    <section className="space-y-3" aria-label={t('Manual targets')}>
      <p className="text-label text-muted">{t('Your own daily targets. Carbs fill the remaining calories. The check-in does not change them.')}</p>
      {field('kcal', t('Calories'), eu())}
      <div className="grid grid-cols-2 gap-3">
        {field('proteinG', t('Protein'), 'g')}
        {field('fatG', t('Fat'), 'g')}
      </div>
      {computed && (
        <p className="text-body tabular-nums" data-testid="manual-carbs">
          {t('Carbs: {n} g', { n: fmt0(computed.carbsG) })}
          {basis ? ` · ${t('{n} {unit} vs. expenditure', { n: signed(roundE(computed.deltaKcal)) })}` : ''}
        </p>
      )}
    </section>
  )
}

/** Grams per kg (stored) as shown: per kg ("2.2") or per lb ("1.0", "0.32"). */
const perWText = (gPerKg: number) => {
  const v = perW(gPerKg)
  return v.toLocaleString(locale(), { minimumFractionDigits: v < 1 && v !== gPerKg ? 2 : 1, maximumFractionDigits: 2 })
}
