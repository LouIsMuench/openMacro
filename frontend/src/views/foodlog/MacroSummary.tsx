import { RollingNumber } from '../../components/RollingNumber'
import { IconFlame } from '../../components/icons'
import type { MacroTotals } from '../../lib/foodLog'
import { toEnergy } from '../../lib/format'
import { macroProgress } from '../../lib/progress'
import type { ISODate } from '../../lib/types'
import { useDayTargets } from '../../store/selectors'
import { t } from '../../i18n'

/** Compact numbers without thousands separator, like the reference header ("1722 / 1514"). */
const plain = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n)))
/** Same, for energy in the chosen unit (kcal / kJ). */
const plainE = (kcal: number | null | undefined) => plain(toEnergy(kcal))

export function MacroSummary({ totals, mode, date }: { totals: MacroTotals; mode: 'eaten' | 'remaining'; date: ISODate }) {
  const targets = useDayTargets(date)
  const items = [
    { key: 'calories', label: <IconFlame width={14} height={14} />, target: targets?.kcal, color: 'bg-kcal' },
    { key: 'protein', label: t('P'), target: targets?.proteinG, color: 'bg-protein' },
    { key: 'fat', label: t('F'), target: targets?.fatG, color: 'bg-fat' },
    { key: 'carbs', label: t('C'), target: targets?.carbsG, color: 'bg-carbs' },
  ] as const
  return (
    <div className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-3 px-4 pb-3">
      {items.map(({ key, label, target, color }) => {
        const p = macroProgress(totals[key], target ?? 0)
        return (
          <div key={key} className="min-w-0">
            <div className="flex items-center gap-1 text-[13px] font-semibold tabular-nums">
              <span className="text-muted">{label}</span>
              {mode === 'eaten' ? (
                <span className="truncate">
                  <RollingNumber value={totals[key]} format={key === 'calories' ? plainE : plain} />
                  <span className="font-normal text-muted"> / {key === 'calories' ? plainE(target) : plain(target)}</span>
                </span>
              ) : (
                <span className="truncate">
                  <RollingNumber value={p.over > 0 ? -p.over : p.remaining} format={key === 'calories' ? plainE : plain} />
                  <span className="font-normal text-muted"> {t('left')}</span>
                </span>
              )}
            </div>
            <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-surface-3">
              <div className={`h-full rounded-full ${color}`} style={{ width: `${p.fraction * 100}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
