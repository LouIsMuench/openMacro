import { RollingNumber } from '../../components/RollingNumber'
import { ProgressBar } from '../../components/ui/ProgressBar'
import type { MacroTotals } from '../../lib/foodLog'
import { macroProgress } from '../../lib/progress'
import type { ISODate } from '../../lib/types'
import { useDayTargets } from '../../store/selectors'
import { t } from '../../i18n'

/** Compact numbers without thousands separator. */
const plain = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n)))

/** Protein / fat / carbs of the day in three columns with bars (the energy line sits in the food log header). */
export function MacroSummary({ totals, mode, date }: { totals: MacroTotals; mode: 'eaten' | 'remaining'; date: ISODate }) {
  const targets = useDayTargets(date)
  const items = [
    { key: 'protein', letter: t('P'), target: targets?.proteinG, color: 'bg-protein', fill: 'var(--color-protein)' },
    { key: 'fat', letter: t('F'), target: targets?.fatG, color: 'bg-fat', fill: 'var(--color-fat)' },
    { key: 'carbs', letter: t('C'), target: targets?.carbsG, color: 'bg-carbs', fill: 'var(--color-carbs)' },
  ] as const
  return (
    <div className="px-4 pb-3">
      <div className="grid grid-cols-3 gap-3">
        {items.map(({ key, letter, target, color, fill }) => {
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
                <ProgressBar fraction={p.fraction} color={fill} className="h-1" />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
