import { useState } from 'react'
import { formatEntryAmount } from '../../lib/foodLog'
import { dayAfter } from '../../lib/progress'
import { eu, fmt0, fmtE, parseNum } from '../../lib/format'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import type { PlateItem } from '../../store/useUI'
import { useUI } from '../../store/useUI'
import { IconChevronUp, IconTrash } from '../icons'
import { IconButton } from '../ui/IconButton'
import { t, tn } from '../../i18n'
import { DayAfterStrip } from './FoodDetail'
import { itemNutrients, itemValid, plateNutrients } from './plateActions'

export { plateGrams, plateNutrients } from './plateActions'

const itemName = (i: PlateItem) => i.food?.name ?? (i.quick?.name.trim() || t('Quick Add'))

/** "502 kcal · 11 P · 3 F · 111 K" for a set of plate lines. */
function SumLine({ items }: { items: PlateItem[] }) {
  const sum = plateNutrients(items)
  return (
    <span className="text-label tabular-nums text-muted">
      {fmtE(sum.calories)} {eu()} · {fmt0(sum.protein)} {t('P')} · {fmt0(sum.fat)} {t('F')} · {fmt0(sum.carbs)} {t('C')}
    </span>
  )
}

/** The one button that logs the plate: it always names how many and when ([T-01]). */
export function PlateLogButton({ items, time, onLog, className = '' }: { items: PlateItem[]; time: string; onLog(): void; className?: string }) {
  return (
    <button className={`btn btn-primary shrink-0 whitespace-nowrap ${className}`} onClick={onLog} disabled={!items.every(itemValid)}>
      {t('Log {n} · {time}', { n: items.length, time })}
    </button>
  )
}

/**
 * Plate footer of the logger (visible on every logger page while the plate has something on it): left the plate with
 * its total (opens the plate page), right the button that logs it.
 */
export function PlateFooter({ items, time, onOpen, onLog }: { items: PlateItem[]; time: string; onOpen(): void; onLog(): void }) {
  if (!items.length) return null
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <button className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left" onClick={onOpen} aria-expanded={false}>
        <span className="flex items-center gap-1 text-body font-medium">
          {t('Plate · {n}', { n: items.length })}
          <IconChevronUp width={16} height={16} aria-hidden />
        </span>
        <SumLine items={items} />
      </button>
      <PlateLogButton items={items} time={time} onLog={onLog} />
    </div>
  )
}

/**
 * The plate as its own page ([T-02]): one row per line (tap → change it on its own page), remove with undo, the total
 * and the day afterwards, save as a meal, clear with undo.
 */
export function PlatePage({
  items,
  onEdit,
  onSaveMeal,
  onSaveRecipe,
  defaultMealName,
}: {
  items: PlateItem[]
  onEdit(item: PlateItem): void
  /** Saves the food lines of the plate as a reusable meal. */
  onSaveMeal(name: string): void
  /** Opens the recipe builder with the plate's foods as ingredients ([R-04]). */
  onSaveRecipe(): void
  defaultMealName: string
}) {
  const date = useUI((s) => s.selectedDate)
  const targets = useDayTargets(date)
  const eaten = useDayTotals(date)
  const [mealName, setMealName] = useState<string | null>(null)
  const { set, showToast } = useUI.getState()
  const sum = plateNutrients(items)
  const after = targets ? dayAfter(eaten, sum, targets) : null

  /** Changes the plate and offers to undo it (the plate is UI state: no store checkpoint needed). */
  const change = (next: PlateItem[], text: string) => {
    const prev = useUI.getState().plate
    set({ plate: next, ...(next.length ? {} : { drawerPlateOpen: false }) })
    showToast(text, { label: t('Undo'), run: () => set({ plate: prev }) })
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="px-4 pt-1">
        <h3 className="truncate text-section font-semibold">{t('Plate · {items}', { items: tn(items.length, '{n} food', '{n} foods') })}</h3>
      </div>
      <ul className="divide-y divide-line px-4 pt-2">
        {items.map((it) => {
          const name = itemName(it)
          const n = itemNutrients(it)
          return (
            <li key={it.key} className="flex min-h-14 items-center gap-2">
              <button className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1.5 text-left" onClick={() => onEdit(it)}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body">{name}</span>
                  <span className="block truncate text-label text-muted">
                    {it.quick
                      ? t('Quick entry')
                      : formatEntryAmount({ servingSize: it.portion.label, servingQty: parseNum(it.amount) ?? 0, servingWeightG: it.portion.grams })}
                  </span>
                </span>
                <span className="shrink-0 text-label tabular-nums text-muted">
                  {fmtE(n.calories)} {eu()}
                </span>
              </button>
              <IconButton
                label={t('Remove {name}', { name })}
                onClick={() =>
                  change(
                    items.filter((x) => x.key !== it.key),
                    t('{name} removed', { name }),
                  )
                }
              >
                <IconTrash width={20} height={20} />
              </IconButton>
            </li>
          )
        })}
      </ul>
      <div className="space-y-3 px-4 pb-4 pt-3">
        <SumLine items={items} />
        {after && <DayAfterStrip after={after} added={sum.calories ?? 0} />}
        {mealName == null ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn" onClick={() => setMealName(defaultMealName)} disabled={!items.some((i) => i.food)}>
              {t('Save as meal')}
            </button>
            <button className="btn" onClick={() => change([], t('Plate cleared'))}>
              {t('Clear plate')}
            </button>
            <button className="btn col-span-2" onClick={onSaveRecipe} disabled={!items.some((i) => i.food)}>
              {t('Save as recipe')}
            </button>
          </div>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!mealName.trim()) return
              onSaveMeal(mealName.trim())
              setMealName(null)
            }}
          >
            <input
              className="field"
              placeholder={t('Meal name, e.g. Breakfast')}
              value={mealName}
              aria-label={t('Meal name')}
              onChange={(e) => setMealName(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn" disabled={!mealName.trim()}>
              {t('Save')}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
