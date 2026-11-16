import { useMemo, useState } from 'react'
import { useAiAvailable } from '../platform/ai'
import { useAppear } from '../components/charts'
import { RollingNumber } from '../components/RollingNumber'
import { Segmented } from '../components/Segmented'
import { useDayView } from '../store/viewPrefs'
import { todayISO } from '../lib/dates'
import { eu, fmt0, fmtE, formatDayLabel } from '../lib/format'
import { balanceSummary, energyBalance } from '../lib/insights'
import { macroProgress } from '../lib/progress'
import { useDayTotals, useSeries, useDayTargets, useTargetsFor } from '../store/selectors'
import { useUI } from '../store/useUI'
import { t } from '../i18n'

const DAYS = 30
/** Macro bars show up to 120 % of the target; the target mark sits at 1 / 1.2. */
const SCALE = 1.2

/** Last 30 days: intake bars vs. the expenditure (or calorie-target) line, plus the daily averages as a list. */
export function EnergyBalance() {
  const s = useSeries()
  const targetsFor = useTargetsFor()
  const shown = useAppear()
  const [ref, setRef] = useState<'expenditure' | 'targets'>('expenditure')
  const days = useMemo(() => energyBalance(s.grid, s.baseTdee, DAYS), [s])
  const line = days.map((d) => (ref === 'expenditure' ? d.expenditure : (targetsFor(d.date)?.kcal ?? null)))
  // Against targets: the average of each day's target (custom programs differ by weekday).
  const logged = days.filter((d) => d.intake != null)
  const avgTarget = logged.length ? logged.reduce((a, d) => a + (targetsFor(d.date)?.kcal ?? 0), 0) / logged.length : undefined
  const sum = balanceSummary(days, ref === 'targets' ? avgTarget : undefined)

  const W = 300,
    H = 120
  const slot = W / DAYS
  const barW = slot * 0.56
  const offset = DAYS - days.length // fewer days than the window: right-align like a timeline
  const max = Math.max(1, ...days.map((d) => d.intake ?? 0), ...line.map((v) => v ?? 0)) * 1.08
  const y = (v: number) => H - (v / max) * H
  const points = line
    .map((v, i) => (v == null ? null : `${(offset + i + 0.5) * slot},${y(v)}`))
    .filter(Boolean)
    .join(' ')
  const unit = eu()

  return (
    <div className="rounded-card bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-micro uppercase tracking-wider text-muted">{t('Last 30 days')}</span>
        <Segmented
          label={t('Compare with')}
          size="sm"
          value={ref}
          onChange={setRef}
          options={[
            ['expenditure', t('Expenditure')],
            ['targets', t('Targets')],
          ]}
        />
      </div>
      <svg viewBox={`0 0 ${W} ${H + 2}`} preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label={t('Energy balance, last 30 days')}>
        {days.map(
          (d, i) =>
            d.intake != null && (
              <rect
                key={d.date}
                x={(offset + i + 0.22) * slot}
                width={barW}
                y={y(d.intake)}
                height={H - y(d.intake)}
                rx={Math.min(4, barW / 2)}
                fill="var(--color-kcal)"
                style={{
                  transform: shown ? 'scaleY(1)' : 'scaleY(0)',
                  transformBox: 'fill-box',
                  transformOrigin: 'bottom',
                  transition: 'transform var(--motion-base) var(--ease-spring)',
                }}
              />
            ),
        )}
        <line x1="0" x2={W} y1={H + 1} y2={H + 1} className="stroke-line" vectorEffect="non-scaling-stroke" />
        {points && (
          <polyline
            points={points}
            fill="none"
            stroke="var(--color-tdee)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ opacity: shown ? 1 : 0, transition: 'opacity var(--motion-base) var(--ease-spring)' }}
          />
        )}
      </svg>
      <dl className="mt-4 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-label text-muted">
            <span className="h-2.5 w-2.5 rounded-full bg-kcal" aria-hidden />
            {t('Intake Ø')}
          </dt>
          <dd className="text-body font-semibold tabular-nums">{sum ? `${fmtE(sum.intake)} ${unit}` : '–'}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-label text-muted">
            <span className="h-0.5 w-2.5 rounded-full bg-tdee" aria-hidden />
            {ref === 'expenditure' ? t('Expenditure Ø') : t('Target Ø')}
          </dt>
          <dd className="text-body font-semibold tabular-nums">{sum ? `${fmtE(sum.reference)} ${unit}` : '–'}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
          <dt className="text-label text-muted">{t('Balance Ø')}</dt>
          <dd className="text-body font-semibold tabular-nums">{sum ? `${sum.difference > 0 ? '+' : ''}${fmtE(sum.difference)} ${unit}` : '–'}</dd>
        </div>
      </dl>
      <p className="mt-3 text-micro text-muted">{sum ? t('Daily averages over logged days') : t('No logged days in the last 30 days')}</p>
    </div>
  )
}

/** Bar against a target on a 120 % scale with the target mark; when over it keeps its colour and runs past the mark. */
function TargetTrack({ ratio, color }: { ratio: number; color: string }) {
  return (
    <div className="relative h-1.5" aria-hidden>
      <div className="absolute inset-0 overflow-hidden rounded-full bg-track">
        <div
          className="h-full w-full origin-left rounded-full transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)]"
          style={{ transform: `scaleX(${Math.min(ratio, SCALE) / SCALE})`, background: color }}
        />
      </div>
      <span
        className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-text/75 outline-1 outline-surface"
        style={{ left: `${(1 / SCALE) * 100}%` }}
      />
    </div>
  )
}

/**
 * The day at the top of the Overview: energy as the main number (eaten or what is left, switchable — the choice is
 * remembered on this device), target and the other value beside it, a composition bar (energy from protein, fat
 * and carbs as shares of the day's target) and one row per macro. Neutral when over: "over", never red.
 */
export function DailyNutrition({ date: fixedDate }: { date?: string } = {}) {
  const selected = useUI((s) => s.selectedDate)
  const date = fixedDate ?? selected
  const totals = useDayTotals(date)
  const targets = useDayTargets(date)
  // Shared with the food log header (store/viewPrefs).
  const [view, setView] = useDayView()
  const aiOn = useAiAvailable()
  const kcal = macroProgress(totals.calories, targets?.kcal ?? 0)
  const macros = [
    { key: 'protein', label: t('Protein'), target: targets?.proteinG, color: 'var(--color-protein)', dot: 'bg-protein', kcalPerG: 4 },
    { key: 'fat', label: t('Fat'), target: targets?.fatG, color: 'var(--color-fat)', dot: 'bg-fat', kcalPerG: 9 },
    { key: 'carbs', label: t('Carbs'), target: targets?.carbsG, color: 'var(--color-carbs)', dot: 'bg-carbs', kcalPerG: 4 },
  ] as const
  // Shares of the day's energy target, laid end to end and capped at the full bar.
  let room = 1
  const shares = macros.map((m) => {
    const share = kcal.target > 0 ? Math.max(0, Math.min(room, (m.kcalPerG * totals[m.key]) / kcal.target)) : 0
    room -= share
    return share
  })
  const over = kcal.over > 0
  const left = view === 'left' && !!targets
  const open = () => {
    const ui = useUI.getState()
    ui.selectDate(date)
    ui.setView('foodlog')
  }

  return (
    // A tap anywhere on the card switches Consumed ⇄ Left; the date opens the journal, the switch stays for keyboards.
    // biome-ignore lint/a11y/noStaticElementInteractions: pointer shortcut only; the Segmented switch is the keyboard path
    // biome-ignore lint/a11y/useKeyWithClickEvents: pointer shortcut only; the Segmented switch is the keyboard path
    <div
      className="rounded-card bg-surface p-4"
      data-testid="today-card"
      onClick={(e) => {
        if (targets && !(e.target as HTMLElement).closest('button, [role="radio"]')) setView(left ? 'eaten' : 'left')
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <button onClick={open} className="hit-44 text-micro uppercase tracking-wider text-muted">
          {formatDayLabel(date, todayISO())}
        </button>
        {targets && (
          <Segmented
            size="sm"
            label={t('Show')}
            value={view}
            onChange={setView}
            options={[
              ['eaten', t('Consumed')],
              ['left', t('Left')],
            ]}
          />
        )}
      </div>
      <button
        onClick={() => (targets ? setView(left ? 'eaten' : 'left') : open())}
        aria-pressed={targets ? left : undefined}
        className="hit-44 flex min-h-11 w-full items-start justify-between gap-4 text-left"
      >
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-display font-bold leading-none">
            <RollingNumber value={left ? (over ? kcal.over : kcal.remaining) : kcal.eaten} format={fmtE} />
          </span>
          <span className="text-label text-muted">{eu()}</span>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-right text-label tabular-nums">
          <dt className="text-muted">{t('Target')}</dt>
          <dd className="font-semibold">{fmtE(targets?.kcal)}</dd>
          {left ? (
            <>
              <dt className="text-muted">{t('Consumed')}</dt>
              <dd className="font-semibold">{fmtE(kcal.eaten)}</dd>
            </>
          ) : (
            <>
              <dt className="text-muted">{over ? t('Over') : t('Left')}</dt>
              <dd className="font-semibold">{targets ? fmtE(over ? kcal.over : kcal.remaining) : '–'}</dd>
            </>
          )}
        </dl>
      </button>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-track" aria-hidden>
        {macros.map((m, i) => (
          <span
            key={m.key}
            className="h-full transition-[width] duration-[var(--motion-base)] ease-[var(--ease-spring)]"
            style={{ width: `${shares[i] * 100}%`, background: m.color }}
          />
        ))}
      </div>
      {left && fixedDate && aiOn && (
        <button type="button" className="btn-text -ml-3 mt-1" onClick={() => useUI.getState().set({ sheet: 'whatfits' })}>
          {t('What fits?')}
        </button>
      )}
      <div className="mt-4 space-y-3">
        {macros.map((m) => {
          const p = macroProgress(totals[m.key], m.target ?? 0)
          const rest = p.over > 0 ? t('{n} g over', { n: fmt0(p.over) }) : t('{n} g left', { n: fmt0(p.remaining) })
          return (
            <div key={m.key} className="text-label tabular-nums">
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${m.dot}`} aria-hidden />
                  {m.label}
                </span>
                {left ? (
                  <span className="text-right">
                    <span className="font-semibold">{rest}</span>
                    <span className="text-muted">
                      {' '}
                      · {fmt0(p.eaten)} / {fmt0(m.target)} g
                    </span>
                  </span>
                ) : (
                  <span className="text-right">
                    {fmt0(p.eaten)} / {fmt0(m.target)} g <span className="text-muted">· {rest}</span>
                  </span>
                )}
              </div>
              <TargetTrack ratio={p.target > 0 ? p.eaten / p.target : 0} color={m.color} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
