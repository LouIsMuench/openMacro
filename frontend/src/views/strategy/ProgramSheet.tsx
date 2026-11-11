import { locale, t } from '../../i18n'
import { Sheet } from '../../components/Sheet'
import { computeCoachedTargets, manualTargets, minFatShare } from '../../lib/coachedProgram'
import { eu, fmt0, fmtE, formatDate, fromEnergy, parseNum, roundE, signed, perW } from '../../lib/format'
import { useBasis, useTargets } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { Segmented } from '../../components/Segmented'
import { highDayOffsets } from '../../lib/program'
import { Slider, weekdays } from './shared'
import { DraftNumInput } from '../../components/Numpad'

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
            <p className="text-label text-muted">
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
                  {perWText(settings.proteinGPerKg)} <span className="text-label font-normal text-muted">{t('g/{wu} trend')}</span>
                </>
              }
              hint={t('Default {n} g/{wu}', { n: perWText(2.2) })}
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
                  {Math.round(Math.max(settings.fatCalorieShare, fatMin) * 100)} <span className="text-label font-normal text-muted">{t('% of kcal')}</span>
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
            <button className="btn btn-primary w-full !py-3 text-body" onClick={() => openSheet('checkin')}>
              {t('Continue to check-in')}
            </button>
          </>
        )}
      </div>
    </Sheet>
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
      <div className="flex items-baseline justify-between text-body">
        <span>{t('Calorie distribution')}</span>
        <span className="text-label text-muted">{program ? t('Higher days') : t('Same every day')}</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {weekdays().map((d, i) => (
          <button
            key={i}
            aria-pressed={high.has(i)}
            aria-label={formatDate(`2026-11-0${2 + i}`, 'dayName')}
            onClick={() => set(high.has(i) ? [...high].filter((x) => x !== i) : [...high, i], extra)}
            className={`rounded-control py-2 text-body font-medium ${high.has(i) ? 'chip-selected' : 'bg-surface-2'}`}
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
          <button className="text-label text-muted underline underline-offset-4" onClick={() => updateSettings({ program: undefined })}>
            {t('Back to the same targets every day')}
          </button>
        </>
      )}
    </section>
  )
}

/** Manual mode: calories, protein and fat as numbers; carbs fill the rest. Saved on each change. */
function ManualTargetsForm() {
  const m = useStore((s) => s.settings.manualTargets)!
  const basis = useBasis()
  const { updateSettings } = useStore.getState()
  const result = manualTargets(m, basis?.tdee)
  const field = (key: keyof typeof m, label: string, unit: string) => (
    <label className="block rounded-card bg-surface-2 p-3">
      <span className="text-label text-muted">{label}</span>
      <span className="flex items-baseline gap-1">
        <DraftNumInput
          className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
          integer
          aria-label={label}
          unit={unit}
          initial={String(key === 'kcal' ? roundE(m.kcal) : m[key])}
          onCommit={(raw) => {
            const v = parseNum(raw)
            // Calories are typed in the chosen unit (kcal / kJ) and stored in kcal.
            if (v != null && v >= 0) updateSettings({ manualTargets: { ...m, [key]: key === 'kcal' ? Math.round(fromEnergy(v)) : v } })
          }}
        />
        <span className="text-label text-muted">{unit}</span>
      </span>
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
      <p className="text-body tabular-nums" data-testid="manual-carbs">
        {t('Carbs: {n} g', { n: fmt0(result.carbsG) })}
        {basis ? ` · ${t('{n} {unit} vs. expenditure', { n: signed(roundE(result.deltaKcal)) })}` : ''}
      </p>
    </section>
  )
}

/** Grams per kg (stored) as shown: per kg ("2.2") or per lb ("1.0", "0.32"). */
const perWText = (gPerKg: number) => {
  const v = perW(gPerKg)
  return v.toLocaleString(locale(), { minimumFractionDigits: v < 1 && v !== gPerKg ? 2 : 1, maximumFractionDigits: 2 })
}
