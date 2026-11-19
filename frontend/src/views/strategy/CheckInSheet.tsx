import { useEffect } from 'react'
import { t } from '../../i18n'
import { Sheet } from '../../components/Sheet'
import { Notice } from '../../components/ui/Notice'
import { describeCheckIn, explainCheckIn } from '../../lib/coaching'
import { previewCheckIn } from '../../lib/checkIn'
import { todayISO } from '../../lib/dates'
import { eu, fmt0, fmtE, roundE, fmtW1, signed } from '../../lib/format'
import { useBasis } from '../../store/selectors'
import { selectData, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { undoable } from '../../store/undo'
import type { MacroTargets } from '../../lib/coachedProgram'
import { pct, pendingProgram, ProgramBars, programWeek, setPendingProgram } from './shared'

const average = (days: MacroTargets[], key: 'kcal' | 'proteinG' | 'fatG' | 'carbsG') => days.reduce((a, d) => a + d[key], 0) / days.length

/**
 * Check-in ([P-04], [P-05]): says first whether the targets change, then before → after as a table of four rows
 * (weekly averages), why, and the basis. "Apply" and "Keep current targets" both come with undo. Opened from the program
 * sheet, it previews the new preferences and stores them only with "Apply"; "Keep current targets" drops them.
 */
export function CheckInSheet() {
  const open = useUI((s) => s.sheet === 'checkin')
  const stored = useStore((s) => s.settings)
  // Preferences from the program sheet: previewed here, written only together with "Apply".
  const draft = open ? pendingProgram() : null
  useEffect(() => {
    if (!open) setPendingProgram(null)
  }, [open])
  const targets = useStore((s) => s.targets)
  const memoBasis = useBasis()
  const { checkIn, declineCheckIn, updateSettings } = useStore.getState()
  const { openSheet } = useUI.getState()
  // Exactly what "Apply" stores (draft and diet break included); the basis comes from the cached series.
  const preview = previewCheckIn(selectData(useStore.getState()), todayISO(), draft, memoBasis)
  const settings = preview?.settings ?? (draft ? { ...stored, ...draft } : stored)
  const why = preview
    ? describeCheckIn(
        explainCheckIn(
          targets ? { kcal: targets.kcal, tdee: targets.basisTdee, trendWeight: targets.basisTrendWeight, goalRate: targets.basisGoalRate } : null,
          { kcal: preview.targets.kcal, tdee: preview.basis.tdee, trendWeight: preview.basis.trendWeight, goalRate: preview.goalRate },
        ),
      )
    : null
  const week = preview ? programWeek(preview.targets, settings.program) : null
  const before = targets ? programWeek(targets, settings.program) : null
  const close = () => openSheet(null)
  /** "Apply" writes the program draft (if any) and the check-in in one step, so one Undo takes back both. */
  const apply = () => {
    undoable(`${t('Check-in complete')} · ${why ?? t('new daily targets active')}`, () => {
      if (draft) updateSettings(draft)
      checkIn(todayISO())
    })
    setPendingProgram(null)
    close()
  }
  /** "Keep current targets" keeps everything as it is: only the declined check-in is recorded, the draft is dropped. */
  const keep = () => {
    undoable(t('Targets unchanged until the next check-in'), () => declineCheckIn(todayISO()))
    setPendingProgram(null)
    close()
  }

  const rows = week
    ? (
        [
          ['kcal', t('Calories'), eu()],
          ['proteinG', t('Protein'), 'g'],
          ['fatG', t('Fat'), 'g'],
          ['carbsG', t('Carbs'), 'g'],
        ] as const
      ).map(([key, name, unit]) => {
        const energy = key === 'kcal'
        const after = energy ? roundE(average(week, key)) : Math.round(average(week, key))
        const prev = before ? (energy ? roundE(average(before, key)) : Math.round(average(before, key))) : null
        return { key, name, unit, after, prev, diff: prev == null ? null : after - prev }
      })
    : []
  const same = rows.length > 0 && rows.every((r) => r.diff === 0)

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('Check-in')}
      footer={
        preview && week ? (
          <div className={`grid gap-2 px-4 py-3 ${targets ? 'grid-cols-[2fr_3fr]' : ''}`}>
            {targets && (
              <button className="btn" onClick={keep}>
                {t('Keep current targets')}
              </button>
            )}
            <button className="btn btn-primary" onClick={apply}>
              {t('Apply')}
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-5 px-4 pb-6 pt-1">
        {settings.manualTargets && (
          <p className="rounded-control bg-surface-2 p-3 text-body" data-testid="manual-note">
            {t('You use manual targets – the check-in shows what the coach would suggest, but your targets stay as they are until you switch back to Coached.')}
          </p>
        )}
        {preview && week ? (
          <>
            <h3 className="text-section font-semibold">{same ? t('Your targets stay the same') : t('New daily targets')}</h3>
            {/* Before → after: one row per value; the difference is neutral text, never a colour. */}
            <table className="w-full text-body tabular-nums" data-testid="checkin-changes">
              <thead>
                <tr className="text-label text-muted">
                  <th className="py-1 text-left font-normal">
                    <span className="sr-only">{t('Value')}</span>
                  </th>
                  {before && <th className="py-1 text-right font-normal">{t('before')}</th>}
                  <th className="py-1 text-right font-normal">{t('new')}</th>
                  {before && (
                    <th className="py-1 text-right font-normal">
                      <span className="sr-only">{t('Change')}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  // Energy values are already in the chosen unit (roundE); all are whole numbers here.
                  <tr key={r.key}>
                    <th scope="row" className="py-2 text-left font-normal">
                      {r.name}
                    </th>
                    {before && <td className="py-2 text-right text-muted">{r.prev == null ? '–' : fmt0(r.prev)}</td>}
                    <td className="py-2 text-right font-semibold">
                      {fmt0(r.after)} <span className="font-normal text-muted">{r.unit}</span>
                    </td>
                    {before && <td className="w-16 py-2 text-right text-label text-muted">{r.diff ? signed(r.diff) : '±0'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {settings.program && <ProgramBars days={week} />}
            {why && (
              <Notice>
                <span data-testid="checkin-why">{why}</span>
              </Notice>
            )}
            <p className="text-label text-muted">
              {t('Based on: {tdee} {unit} expenditure · {kg} {wu} trend · {rate}/week', {
                tdee: fmtE(preview.basis.tdee),
                kg: fmtW1(preview.basis.trendWeight),
                rate: pct(preview.goalRate),
              })}
            </p>
            <p className="text-body">{t('Next check-in in 7 days.')}</p>
          </>
        ) : (
          <p className="text-label text-muted">{t('Log a weight first so trend and expenditure can be calculated.')}</p>
        )}
      </div>
    </Sheet>
  )
}
