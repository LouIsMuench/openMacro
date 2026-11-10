import { useMemo, useState } from 'react'
import { t } from '../../i18n'
import { WaterfallChart } from '../../components/BarCharts'
import { Segmented } from '../../components/Segmented'
import { daysBetween, todayISO } from '../../lib/dates'
import { fmt1, formatDate, fmtW1, toW, wu } from '../../lib/format'
import { projectedEndDate } from '../../lib/goalPlan'
import { goalWaterfall } from '../../lib/metrics'
import { useSeries } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { Card, Screen, Tile } from '../Details'
import { Legend, swatch } from './shared'

export function GoalDetail() {
  const s = useSeries()
  const goals = useStore((st) => st.goals)
  const goal = goals.at(-1)
  const [mode, setMode] = useState<'scale' | 'trend'>('scale')
  const today = todayISO()
  const dates = useMemo(() => s.grid.map((d) => d.date), [s.grid])
  const values = mode === 'scale' ? s.grid.map((d) => d.scaleWeight) : s.trendWeight
  const color = mode === 'scale' ? 'var(--color-carbs)' : 'var(--color-trend)'
  const wfKg = goal?.goalWeight != null ? goalWaterfall(dates, values, goal.start, goal.goalWeight) : null
  // Shown in the chosen weight unit (bars, axis and tooltip).
  const wf = wfKg && {
    start: toW(wfKg.start)!,
    current: toW(wfKg.current)!,
    steps: wfKg.steps.map((st) => ({ ...st, from: toW(st.from)!, to: toW(st.to)! })),
  }
  const latest = [...values].reverse().find((v) => v != null) ?? null
  const eta = goal?.goalWeight != null && latest != null ? projectedEndDate(latest, goal.goalWeight, goal.rate, today) : null

  return (
    <Screen title={t('Goal Progress')}>
      <div className="mx-4 mb-3">
        <Segmented
          label={t('Weight')}
          stretch
          value={mode}
          onChange={setMode}
          options={[
            ['scale', t('Scale Weight')],
            ['trend', t('Trend Weight')],
          ]}
        />
      </div>
      {!goal || goal.goalWeight == null ? (
        <div className="mx-4 rounded-card bg-surface p-4 text-body">
          <p className="mb-3">{t('Set a goal weight to see your progress week by week.')}</p>
          <button className="btn btn-primary w-full" onClick={() => useUI.getState().openSheet('goal')}>
            {t('Set goal weight')}
          </button>
        </div>
      ) : (
        <>
          <div className="px-5 pb-2">
            <div className="text-label text-muted">{t('Distance')}</div>
            <div className="mt-0.5 text-display font-bold tabular-nums" data-testid="goal-distance">
              {wf ? fmt1(wf.current) : '–'}
              <span className="ml-1 text-body font-normal text-muted">{wu()}</span>
            </div>
            <div className="mt-1.5 text-label text-muted">
              {formatDate(goal.start, 'medium')} – {t('Today')}
            </div>
          </div>
          {wf ? (
            <WaterfallChart wf={wf} color={color} direction={goal.goalWeight < goal.startWeight ? 'lose' : 'gain'} />
          ) : (
            <p className="mx-5 py-10 text-center text-sm text-muted">{t('No data yet')}</p>
          )}
          <Legend
            items={[
              [swatch(color), t('Away')],
              [swatch(`color-mix(in srgb, ${color} 45%, var(--color-bg))`), t('Towards')],
            ]}
          />
          <h2 className="mx-5 mb-3 mt-8 text-2xl font-semibold">{t('Insights & Data')}</h2>
          <Card>
            <Tile value={fmtW1(goal.goalWeight)} unit={wu()} title={t('Target Weight')} text={t('The target you selected for this goal.')} />
            <Tile
              value={String(daysBetween(goal.start, today))}
              unit={daysBetween(goal.start, today) === 1 ? t('day') : t('days')}
              title={t('Duration')}
              text={t('The number of days you have been pursuing your current goal.')}
            />
            <Tile
              value={eta ? formatDate(eta, 'short') : '–'}
              unit={eta ? eta.slice(0, 4) : ''}
              title={t('Optimistic ETA')}
              text={
                mode === 'scale'
                  ? t('When you would reach your goal if you achieve and keep your planned rate, based on scale weight.')
                  : t('When you would reach your goal if you achieve and keep your planned rate, based on trend weight.')
              }
            />
          </Card>
        </>
      )}
    </Screen>
  )
}

// ---------------------------------------------------------------- habits
