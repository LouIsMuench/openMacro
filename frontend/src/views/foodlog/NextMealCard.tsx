import { useState } from 'react'
import { logSuggestion, logUsualMeal, mealTitle, openUsualMeal, useUsualMeal } from '../../store/usualMeal'
import { IconClose, IconPlus } from '../../components/icons'
import { IconButton } from '../../components/ui/IconButton'
import { formatEntryAmount, hourToTime, nutrientsForGrams } from '../../lib/foodLog'
import { eu, fmt0, fmtE } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { t } from '../../i18n'

const amountOf = (qty: number, label: string, grams: number) => formatEntryAmount({ servingSize: label, servingQty: qty, servingWeightG: grams })

/**
 * "Now · usual at this time" ([U-01]–[U-03]): every food of the usual meal with its amount, one button that logs it
 * at the named time (with undo), tap on the list to adjust it in the logger first; alternatives as rows with "+".
 */
export function NextMealCard({ date, hour }: { date: ISODate; hour: number }) {
  const meal = useUsualMeal(date, [hour])
  const dismissed = useUI((s) => s.nextMealDismissed === `${date}-${hour}`)
  const logs = useStore((s) => s.foodLogs)
  const [all, setAll] = useState(false)
  if (!meal || dismissed) return null
  const time = hourToTime(meal.hour)
  const parts =
    meal.source === 'foods'
      ? meal.foods.map((f) => ({ key: f.food.id, name: f.food.name, amount: amountOf(f.qty, f.portion.label, f.portion.grams) }))
      : logs.filter((e) => meal.copyIds.includes(e.id)).map((e) => ({ key: e.id, name: e.foodName, amount: e.servingQty != null ? formatEntryAmount(e) : '' }))
  const shown = all || parts.length <= 3 ? parts : parts.slice(0, 3)
  const hide = () => {
    const { set, showToast } = useUI.getState()
    const before = useUI.getState().nextMealDismissed
    set({ nextMealDismissed: `${date}-${hour}` })
    showToast(t('Hidden for {time}', { time }), { label: t('Undo'), run: () => useUI.getState().set({ nextMealDismissed: before }) })
  }
  return (
    <section className="mx-4 mb-3 mt-1 rounded-card bg-surface p-4" aria-label={t('Usual at this time')} data-testid="next-meal">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-micro font-semibold uppercase tracking-wide text-muted">{t('Now {time} · usual at this time', { time })}</h2>
        <IconButton label={t('Hide for now')} onClick={hide} className="-my-2 -mr-2 !bg-transparent">
          <IconClose width={20} height={20} />
        </IconButton>
      </div>
      {/* The list opens the logger with these foods, to change something before logging. */}
      <button
        type="button"
        className="mt-1 block w-full rounded-control text-left active:bg-surface-2"
        aria-label={t('Adjust {name} before logging', { name: mealTitle(meal) })}
        onClick={() => openUsualMeal(meal, date)}
      >
        <ul className="space-y-0.5">
          {shown.map((p) => (
            <li key={p.key} className="truncate text-body">
              {p.name}
              {p.amount && <span className="text-muted"> · {p.amount}</span>}
            </li>
          ))}
        </ul>
        <span className="mt-1 block text-label text-muted tabular-nums">
          {fmtE(meal.totals.calories)} {eu()} · {fmt0(meal.totals.protein)} {t('P')} · {fmt0(meal.totals.fat)} {t('F')} · {fmt0(meal.totals.carbs)} {t('C')}
        </span>
      </button>
      {parts.length > 3 && !all && (
        <button type="button" className="btn-text -ml-3" onClick={() => setAll(true)}>
          {t('+{n} more', { n: parts.length - 3 })}
        </button>
      )}
      <button className="btn btn-primary mt-3 w-full" onClick={() => logUsualMeal(meal, date)}>
        {t('Log · {time}', { time })}
      </button>
      {meal.alternatives.length > 0 && (
        <>
          <h3 className="mt-4 text-micro font-semibold uppercase tracking-wide text-muted">{t('Or')}</h3>
          <ul className="divide-y divide-line">
            {meal.alternatives.map((s) => {
              const n = s.food.per100g ? nutrientsForGrams(s.food.per100g, s.qty * s.portion.grams) : null
              return (
                <li key={s.food.id} className="flex min-h-14 items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body">{s.food.name}</span>
                    <span className="block truncate text-label text-muted tabular-nums">
                      {amountOf(s.qty, s.portion.label, s.portion.grams)}
                      {n ? ` · ${fmtE(n.calories)} ${eu()}` : ''}
                    </span>
                  </span>
                  <IconButton label={t('Log {name} at {time}', { name: s.food.name, time })} onClick={() => logSuggestion(s, date, meal.hour)}>
                    <IconPlus width={20} height={20} />
                  </IconButton>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
