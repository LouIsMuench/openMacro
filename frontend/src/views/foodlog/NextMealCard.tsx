import { logSuggestion, logUsualMeal, mealTitle, useUsualMeal } from '../../store/usualMeal'
import { IconClose } from '../../components/icons'
import { hourToTime, portionLabel } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtE } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { useUI } from '../../store/useUI'
import { t } from '../../i18n'

/** "Now · usual at this time": the meal you usually have this hour, logged with one tap; alternatives as chips. */
export function NextMealCard({ date, hour }: { date: ISODate; hour: number }) {
  const meal = useUsualMeal(date, [hour])
  const dismissed = useUI((s) => s.nextMealDismissed === `${date}-${hour}`)
  if (!meal || dismissed) return null
  const time = hourToTime(hour)
  return (
    <section className="mx-4 mb-3 mt-1 rounded-2xl bg-surface-2 p-4" aria-label={t('Usual at this time')} data-testid="next-meal">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Now {time} · usual at this time', { time })}</span>
        <button
          className="hit-44 -mr-1 grid h-7 w-7 place-items-center rounded-full text-muted"
          aria-label={t('Hide for now')}
          onClick={() => useUI.getState().set({ nextMealDismissed: `${date}-${hour}` })}
        >
          <IconClose width={16} height={16} />
        </button>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-semibold">{mealTitle(meal)}</div>
          <div className="truncate text-[13px] text-muted tabular-nums">
            {fmtE(meal.totals.calories)} {eu()} · {fmt0(meal.totals.protein)} {t('P')} · {fmt0(meal.totals.fat)} {t('F')} · {fmt0(meal.totals.carbs)} {t('C')} ·{' '}
            {t('{n}× in {d} days', { n: meal.days, d: meal.window })}
          </div>
        </div>
        <button className="btn btn-primary !rounded-full !px-4 !py-2.5 text-sm" onClick={() => logUsualMeal(meal, date)}>
          {t('Log')}
        </button>
      </div>
      {meal.alternatives.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {meal.alternatives.map((s) => (
            <button key={s.food.id} className="rounded-full bg-surface-3 px-3 py-2 text-[13px]" onClick={() => logSuggestion(s, date, hour)}>
              {s.food.name} {fmt1(s.qty)} {s.portion.label === 'g' ? 'g' : portionLabel(s.portion.label)}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
