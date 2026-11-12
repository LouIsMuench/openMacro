import { useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { computeCoachedTargets } from '../../lib/coachedProgram'
import { startDietBreak } from '../../lib/program'
import { todayISO } from '../../lib/dates'
import { eu, fmtE, formatDate } from '../../lib/format'
import { useBasis } from '../../store/selectors'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { t } from '../../i18n'

/**
 * Diet break ([P-07]): 1–4 weeks at maintenance. Shows the maintenance calories it will set (as the check-in would
 * compute them with rate 0) and starts the break and the check-in together, so the new targets apply at once.
 */
export function DietBreakSheet() {
  const open = useUI((s) => s.sheet === 'dietbreak')
  const settings = useStore((s) => s.settings)
  const basis = useBasis()
  const [weeks, setWeeks] = useState('2')
  const today = todayISO()
  const close = () => useUI.getState().openSheet(null)
  const until = startDietBreak(settings.goalRatePctPerWeek, Number(weeks), today).until
  const maintenance = basis
    ? computeCoachedTargets({
        currentBaseTdee: basis.tdee,
        currentTrendWeight: basis.trendWeight,
        goalRatePctPerWeek: 0,
        proteinGPerKg: settings.proteinGPerKg,
        fatCalorieShare: settings.fatCalorieShare,
      }).kcal
    : null
  const start = () => {
    const { startDietBreak: begin, checkIn } = useStore.getState()
    close()
    undoable(t('Diet break until {date}', { date: formatDate(until, 'medium') }), () => {
      begin(Number(weeks), today)
      checkIn(today)
    })
  }
  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('Diet break')}
      size="auto"
      footer={
        <div className="px-4 py-3">
          <button className="btn btn-primary w-full" onClick={start} disabled={maintenance == null}>
            {t('Start break')}
          </button>
        </div>
      }
    >
      <div className="space-y-4 px-4 pb-4 pt-1">
        <p className="text-body text-muted">{t('A few weeks at maintenance, then back to your rate.')}</p>
        <Segmented
          label={t('Diet break length')}
          stretch
          tone="select"
          value={weeks}
          onChange={setWeeks}
          options={['1', '2', '3', '4'].map((w) => [w, t('{n} wk', { n: w })] as const)}
        />
        {maintenance != null ? (
          <p className="text-body tabular-nums" data-testid="diet-break-preview">
            {t('Maintenance until {date}: {kcal} {unit}', { date: formatDate(until, 'medium'), kcal: fmtE(maintenance), unit: eu() })}
          </p>
        ) : (
          <p className="text-label text-muted">{t('Log a weight first so trend and expenditure can be calculated.')}</p>
        )}
      </div>
    </Sheet>
  )
}
