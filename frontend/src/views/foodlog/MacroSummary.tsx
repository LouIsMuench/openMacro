import { RollingNumber } from '../../components/RollingNumber'
import type { MacroTotals } from '../../lib/foodLog'
import { eu, toEnergy } from '../../lib/format'
import { macroProgress } from '../../lib/progress'
import type { ISODate } from '../../lib/types'
import { useDayTargets } from '../../store/selectors'
import { t } from '../../i18n'

/** Compact numbers without thousands separator. */
const plain = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n)))
/** Same, for energy in the chosen unit (kcal / kJ). */
const plainE = (kcal: number | null | undefined) => plain(toEnergy(kcal))

/** A progress bar: track and fill (same colour when over). */
function Fill({ fraction, color, height }: { fraction: number; color: string; height: string }) {
  return (
    <div className={`${height} overflow-hidden rounded-full bg-track`} aria-hidden>
      <div
        className={`h-full w-full origin-left rounded-full transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)] ${color}`}
        style={{ transform: `scaleX(${fraction})` }}
      />
    </div>
  )
}

/** The day's energy on one line with a full-width bar, then protein / fat / carbs in three columns. */
export function MacroSummary({ totals, mode, date }: { totals: MacroTotals; mode: 'eaten' | 'remaining'; date: ISODate }) {
  const targets = useDayTargets(date)
  const kcal = macroProgress(totals.calories, targets?.kcal ?? 0)
  const items = [
    { key: 'protein', letter: t('P'), target: targets?.proteinG, color: 'bg-protein' },
    { key: 'fat', letter: t('F'), target: targets?.fatG, color: 'bg-fat' },
    { key: 'carbs', letter: t('C'), target: targets?.carbsG, color: 'bg-carbs' },
  ] as const
  return (
    <div className="px-4 pb-3">
      <div className="text-body font-semibold tabular-nums">
        {mode === 'eaten' ? (
          <>
            <RollingNumber value={totals.calories} format={plainE} />
            <span className="font-normal text-muted">
              {' '}
              / {plainE(targets?.kcal)} {eu()}
            </span>
          </>
        ) : (
          <>
            <RollingNumber value={kcal.over > 0 ? -kcal.over : kcal.remaining} format={plainE} />
            <span className="font-normal text-muted">
              {' '}
              {eu()} {t('left')}
            </span>
          </>
        )}
      </div>
      <div className="mt-1.5">
        <Fill fraction={kcal.fraction} color="bg-kcal" height="h-1.5" />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {items.map(({ key, letter, target, color }) => {
          const p = macroProgress(totals[key], target ?? 0)
          return (
            <div key={key} className="min-w-0">
              <div className="flex items-center gap-1.5 text-label font-semibold tabular-nums">
                <span className={`h-2 w-2 shrink-0 rounded-full ${color}`} aria-hidden />
                <span className="text-muted">{letter}</span>
                {mode === 'eaten' ? (
                  <span className="truncate">
                    <RollingNumber value={totals[key]} format={plain} />
                    <span className="font-normal text-muted"> / {plain(target)}</span>
                  </span>
                ) : (
                  <span className="truncate">
                    <RollingNumber value={p.over > 0 ? -p.over : p.remaining} format={plain} />
                    <span className="font-normal text-muted"> {t('left')}</span>
                  </span>
                )}
              </div>
              <div className="mt-1.5">
                <Fill fraction={p.fraction} color={color} height="h-1" />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
