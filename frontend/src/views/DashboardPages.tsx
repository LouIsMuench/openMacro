import { useMemo, useState } from 'react'
import { RollingNumber } from '../components/RollingNumber'
import { Segmented } from '../components/Segmented'
import { todayISO } from '../lib/dates'
import { fmt0, fmtE, formatDayLabel } from '../lib/format'
import { balanceSummary, energyBalance } from '../lib/insights'
import { macroProgress } from '../lib/progress'
import { useDayTotals, useSeries, useDayTargets, useTargetsFor } from '../store/selectors'
import { useUI } from '../store/useUI'
import { t } from '../i18n'

const DAYS = 30

/** Last 30 days: intake bars vs. a dotted expenditure (or calorie-target) line, plus the averaged difference. */
export function EnergyBalance() {
  const s = useSeries()
  const targetsFor = useTargetsFor()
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
  const offset = DAYS - days.length // fewer days than the window: right-align like a timeline
  const max = Math.max(1, ...days.map((d) => d.intake ?? 0), ...line.map((v) => v ?? 0)) * 1.08
  const y = (v: number) => H - (v / max) * H
  const points = line
    .map((v, i) => (v == null ? null : `${(offset + i + 0.5) * slot},${y(v)}`))
    .filter(Boolean)
    .join(' ')

  return (
    <div className="rounded-card bg-surface p-4">
      <svg viewBox={`0 0 ${W} ${H + 2}`} preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label={t('Energy balance, last 30 days')}>
        {days.map(
          (d, i) =>
            d.intake != null && (
              <rect key={d.date} x={(offset + i + 0.22) * slot} width={slot * 0.56} y={y(d.intake)} height={H - y(d.intake)} rx={1} fill="var(--color-kcal)" />
            ),
        )}
        <line x1="0" x2={W} y1={H + 1} y2={H + 1} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        {points && (
          <polyline
            points={points}
            fill="none"
            stroke="var(--color-tdee)"
            strokeWidth="2.5"
            strokeDasharray="0.1 6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className="mt-1 text-right text-xs text-muted">{t('Last 30 days')}</div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-start text-center tabular-nums">
        <div>
          <div className="text-2xl font-semibold">{sum ? fmtE(sum.intake) : '–'}</div>
          <div className="flex items-center justify-center gap-1 text-xs text-muted">
            <span className="h-2.5 w-2.5 rounded-sm bg-kcal" />
            {t('Nutrition')}
          </div>
        </div>
        <div className="pt-1 text-xl text-muted">−</div>
        <div>
          <div className="text-2xl font-semibold">{sum ? fmtE(sum.reference) : '–'}</div>
          <div className="flex items-center justify-center gap-1 text-xs text-muted">
            <span className="h-0.5 w-3 rounded bg-tdee" />
            {ref === 'expenditure' ? t('Expenditure') : t('Target')}
          </div>
        </div>
        <div className="pt-1 text-xl text-muted">=</div>
        <div>
          <div className="text-2xl font-semibold">{sum ? `${sum.difference > 0 ? '+' : ''}${fmtE(sum.difference)}` : '–'}</div>
          <div className="text-xs text-muted">{t('Difference')}</div>
        </div>
      </div>
      <p className="mt-1 text-center text-micro text-muted">{sum ? t('Daily averages over logged days') : t('No logged days in the last 30 days')}</p>
      <Segmented
        label={t('Compare with')}
        className="mx-auto mt-4"
        value={ref}
        onChange={setRef}
        options={[
          ['expenditure', t('Expenditure')],
          ['targets', t('Targets')],
        ]}
      />
    </div>
  )
}

/** Gauge of the selected day's calories plus macro bars (neutral colours, also when over target). */
export function DailyNutrition() {
  const date = useUI((s) => s.selectedDate)
  const totals = useDayTotals(date)
  const targets = useDayTargets(date)
  const [mode, setMode] = useState<'consumed' | 'remaining'>('consumed')
  const kcal = macroProgress(totals.calories, targets?.kcal ?? 0)

  const r = 80,
    c = 2 * Math.PI * r,
    arc = c * 0.75
  const big = mode === 'consumed' ? { v: kcal.eaten, l: t('Consumed') } : { v: kcal.remaining, l: t('Remaining') }
  const side = mode === 'consumed' ? { v: kcal.remaining, l: t('Remaining') } : { v: kcal.eaten, l: t('Consumed') }
  const macros = [
    { key: 'protein', label: t('Protein'), target: targets?.proteinG, color: 'var(--color-protein)' },
    { key: 'fat', label: t('Fat'), target: targets?.fatG, color: 'var(--color-fat)' },
    { key: 'carbs', label: t('Carbs'), target: targets?.carbsG, color: 'var(--color-carbs)' },
  ] as const

  return (
    <div className="rounded-card bg-surface p-4">
      <div className="text-right text-xs text-muted">{formatDayLabel(date, todayISO())}</div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <div className="text-center">
          <div className="text-2xl font-semibold tabular-nums">
            <RollingNumber value={side.v} format={fmtE} />
          </div>
          <div className="text-xs text-muted">{side.l}</div>
        </div>
        <div className="relative h-[170px] w-[180px]">
          <svg viewBox="0 0 180 180" className="h-[180px] w-[180px]" aria-hidden>
            <circle
              cx="90"
              cy="90"
              r={r}
              fill="none"
              stroke="var(--color-surface-3)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={`${arc} ${c}`}
              transform="rotate(135 90 90)"
            />
            {kcal.fraction > 0 && (
              <circle
                cx="90"
                cy="90"
                r={r}
                fill="none"
                stroke="var(--color-kcal)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${arc * kcal.fraction} ${c}`}
                transform="rotate(135 90 90)"
              />
            )}
          </svg>
          <div className="absolute inset-x-0 top-[58px] text-center">
            <div className="text-display font-bold leading-none tabular-nums">
              <RollingNumber value={big.v} format={fmtE} />
            </div>
            <div className="mt-1 text-sm text-muted">{big.l}</div>
          </div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-semibold tabular-nums">{fmtE(targets?.kcal)}</div>
          <div className="text-xs text-muted">{t('Target')}</div>
        </div>
      </div>
      <div className="mt-1 grid grid-cols-3 gap-3">
        {macros.map((m) => {
          const p = macroProgress(totals[m.key], m.target ?? 0)
          return (
            <div key={m.key} className="text-center">
              <div className="text-xs text-muted">{m.label}</div>
              <div className="my-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full" style={{ width: `${p.fraction * 100}%`, background: m.color }} />
              </div>
              <div className="text-label font-semibold tabular-nums">
                {mode === 'consumed' ? `${fmt0(p.eaten)} / ${fmt0(m.target)}g` : t('{n} g left', { n: fmt0(p.remaining) })}
              </div>
            </div>
          )
        })}
      </div>
      <Segmented
        label={t('Show')}
        className="mx-auto mt-4"
        value={mode}
        onChange={setMode}
        options={[
          ['consumed', t('Consumed')],
          ['remaining', t('Remaining')],
        ]}
      />
    </div>
  )
}
