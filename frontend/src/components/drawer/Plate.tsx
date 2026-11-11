import { useRef, useState } from 'react'
import { useBackLayer } from '../useBackLayer'
import { NumInput, useAppNumpad } from '../Numpad'
import { nutrientsForGrams, portionLabel, portionsFor, sumNutrients } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, parseNum } from '../../lib/format'
import type { FoodItem, Portion } from '../../lib/types'
import type { PlateItem } from '../../store/useUI'
import { IconChevronDown, IconChevronUp, IconTrash } from '../icons'
import { t, tn } from '../../i18n'
import { OperatorKeys, resolveExpression } from './OperatorKeys'

export const plateGrams = (i: PlateItem) => (parseNum(i.amount) ?? 0) * i.portion.grams

export const plateNutrients = (items: PlateItem[]) => sumNutrients(items.map((i) => nutrientsForGrams(i.food.per100g!, plateGrams(i))))

/** Amount input + unit picker (g, ml, serving, slice …) for one food. */
export function AmountInput({
  food,
  amount,
  portion,
  onChange,
  label,
  ops = false,
}: {
  food: Pick<FoodItem, 'portions' | 'defaultServing'>
  amount: string
  portion: Portion
  onChange(amount: string, portion: Portion): void
  label: string
  /** Show × / ÷ keys (where there is room). Typed calculations work everywhere. */
  ops?: boolean
}) {
  const options = portionsFor(food)
  const input = useRef<HTMLInputElement>(null)
  const appNumpad = useAppNumpad()
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      <NumInput
        ref={input}
        className={`field shrink-0 !px-2 !py-1.5 text-right tabular-nums ${ops && !appNumpad ? '!w-24' : '!w-16'}`}
        value={amount}
        aria-label={t('Amount {name}', { name: label })}
        label={label}
        unit={portion.label === 'g' ? 'g' : portionLabel(portion.label)}
        onChange={(v) => onChange(v, portion)}
        onFocus={(e) => e.target.select()}
        onBlur={() => onChange(resolveExpression(amount), portion)}
      />
      {ops && !appNumpad && <OperatorKeys value={amount} onChange={(v) => onChange(v, portion)} input={input} />}
      {options.length > 1 ? (
        <select
          className="min-w-0 max-w-[9rem] flex-1 rounded-control border border-line bg-surface-2 px-1.5 py-1.5 text-label"
          value={portion.label}
          aria-label={t('Unit {name}', { name: label })}
          onChange={(e) => {
            const next = options.find((o) => o.label === e.target.value)!
            // Keep the same total weight when switching units, rounded to a sensible amount.
            const grams = (parseNum(amount) ?? 0) * portion.grams
            const q = grams > 0 ? grams / next.grams : next.label === 'g' ? 100 : 1
            onChange(String(Math.round(q * (next.label === 'g' || next.label === 'ml' ? 1 : 10)) / (next.label === 'g' || next.label === 'ml' ? 1 : 10)), next)
          }}
        >
          {options.map((o) => (
            <option key={o.label} value={o.label}>
              {o.label === 'g' ? 'g' : `${portionLabel(o.label)}${o.label === 'ml' ? '' : ` (${fmt1(o.grams)} g)`}`}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-label text-muted">g</span>
      )}
    </div>
  )
}

/** Multi-Add Plate: collects foods from scan/search, adjust amounts, then log all at once. */
export function Plate({
  items,
  onChange,
  onLog,
  onSaveMeal,
}: {
  items: PlateItem[]
  onChange(items: PlateItem[]): void
  onLog(): void
  /** Saves the plate as a reusable meal. */
  onSaveMeal?(name: string): void
}) {
  const [expanded, setExpanded] = useState(false)
  const [mealName, setMealName] = useState<string | null>(null)
  useBackLayer(expanded && items.length > 0, () => setExpanded(false))
  if (!items.length) return null
  const sum = plateNutrients(items)

  return (
    <div className="bg-surface-2/60">
      {expanded && (
        <ul className="max-h-56 space-y-1.5 overflow-y-auto px-4 pt-3">
          {items.map((it) => (
            <li key={it.key} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-body">{it.food.name}</span>
              <AmountInput
                food={it.food}
                amount={it.amount}
                portion={it.portion}
                label={it.food.name}
                onChange={(amount, portion) => onChange(items.map((x) => (x.key === it.key ? { ...x, amount, portion } : x)))}
              />
              <button className="p-1 text-muted" onClick={() => onChange(items.filter((x) => x.key !== it.key))} aria-label={t('Remove from plate')}>
                <IconTrash width={16} height={16} />
              </button>
            </li>
          ))}
          <li className="flex justify-end gap-4">
            {onSaveMeal && mealName == null && (
              <button className="px-1 py-1 text-label underline underline-offset-4" onClick={() => setMealName('')}>
                {t('Save as meal')}
              </button>
            )}
            <button className="px-1 py-1 text-label text-muted underline underline-offset-4" onClick={() => onChange([])}>
              {t('Clear plate')}
            </button>
          </li>
          {onSaveMeal && mealName != null && (
            <li>
              <form
                className="flex gap-2 pb-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!mealName.trim()) return
                  onSaveMeal(mealName.trim())
                  setMealName(null)
                }}
              >
                <input
                  className="field !py-1.5 text-body"
                  placeholder={t('Meal name, e.g. Breakfast')}
                  value={mealName}
                  aria-label={t('Meal name')}
                  onChange={(e) => setMealName(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="btn !py-1.5 text-body" disabled={!mealName.trim()}>
                  {t('Save')}
                </button>
              </form>
            </li>
          )}
        </ul>
      )}
      <div className="flex items-center gap-3 px-4 py-3">
        <button className="min-w-0 flex-1 text-left" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
          <div className="flex items-center gap-1 text-body font-medium">
            {t('Plate · {items}', { items: tn(items.length, '{n} food', '{n} foods') })}
            {expanded ? <IconChevronDown width={16} height={16} /> : <IconChevronUp width={16} height={16} />}
          </div>
          <div className="text-label tabular-nums text-muted">
            {fmtE(sum.calories)} {eu()} ·{' '}
            <span className="text-protein">
              {fmt0(sum.protein)}
              {t('P')}
            </span>{' '}
            <span className="text-carbs">
              {fmt0(sum.carbs)}
              {t('C')}
            </span>{' '}
            <span className="text-fat">
              {fmt0(sum.fat)}
              {t('F')}
            </span>
          </div>
        </button>
        <button className="btn btn-primary" onClick={onLog} disabled={items.some((i) => !(plateGrams(i) > 0))}>
          {t('Log')}
        </button>
      </div>
    </div>
  )
}
