import { t } from '../../i18n'
import type { ReactNode } from 'react'
import { IconFlame } from '../../components/icons'
import { Sheet } from '../../components/Sheet'
import { describeCheckIn, explainCheckIn } from '../../lib/coaching'
import { computeCoachedTargets } from '../../lib/coachedProgram'
import { todayISO } from '../../lib/dates'
import { eu, fmtE, roundE, fmtW1 } from '../../lib/format'
import { change } from '../../lib/goalPlan'
import { useBasis } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { undoable } from '../../store/undo'
import { distributeWeekly, highDayOffsets, UNIFORM } from '../../lib/program'
import type { MacroTargets } from '../../lib/coachedProgram'
import { pct, ProgramBars } from './shared'

/** One "What changed?" row: the weekly average of a target, compared with the current program. */
function ChangeRow({ icon, what, before, after, unit }: { icon: ReactNode; what: string; before: number | null; after: number; unit: string }) {
  const c = change(before, after)
  const amount = `${c.by} ${unit}`
  return (
    <li className="flex items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-body font-bold">{icon}</span>
      <span>
        <span className="block text-label text-muted">{t('Average {what} next week', { what })}</span>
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
  const { openSheet } = useUI.getState()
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
          <p className="rounded-control bg-surface-2 p-3 text-body" data-testid="manual-note">
            {t('You use manual targets – the check-in shows what the coach would suggest, but your targets stay as they are until you switch back to Coached.')}
          </p>
        )}
        {basis && next && week ? (
          <>
            <h3 className="text-center text-section font-[650]">{t('Your program update is here!')}</h3>
            <ProgramBars days={week} />
            <section>
              <h3 className="mb-3 text-section font-bold">{t('What changed?')}</h3>
              <ul className="space-y-3" data-testid="checkin-changes">
                <ChangeRow
                  icon={<IconFlame width={20} height={20} />}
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
                <p className="mt-4 rounded-control bg-surface-2 p-3 text-body" data-testid="checkin-why">
                  {why}
                </p>
              )}
              <p className="mt-2 text-label text-muted">
                {t('Based on: {tdee} {unit} expenditure · {kg} {wu} trend · {rate}/week', {
                  tdee: fmtE(basis.tdee),
                  kg: fmtW1(basis.trendWeight),
                  rate: pct(settings.goalRatePctPerWeek),
                })}
              </p>
            </section>
            <section>
              <h3 className="mb-1 text-section font-bold">{t('What’s next?')}</h3>
              <p className="text-body">
                {t(
                  'Keep logging your food and weight. At the next weekly check-in the coach uses that data to review your program and keep your targets in line with your goal.',
                )}
              </p>
            </section>
            <div className="space-y-2">
              {targets && (
                <button
                  className="btn w-full !py-3 text-body"
                  onClick={() => {
                    undoable(t('Targets unchanged until the next check-in'), () => declineCheckIn(todayISO()))
                    close()
                  }}
                >
                  {t('Decline')}
                </button>
              )}
              <button
                className="btn btn-primary w-full !py-3 text-body"
                onClick={() => {
                  undoable(`${t('Check-in complete')} · ${why ?? t('new daily targets active')}`, () => checkIn(todayISO()))
                  close()
                }}
              >
                {t('Accept Program Changes')}
              </button>
            </div>
          </>
        ) : (
          <p className="text-label text-muted">{t('Log a weight first so trend and expenditure can be calculated.')}</p>
        )}
      </div>
    </Sheet>
  )
}
