import { useState } from 'react'
import { portionLabel } from '../../lib/foodLog'
import { fmt0, fmt1, formatDate, parseNum } from '../../lib/format'
import { mealToParts, mealTotals, withItemQty } from '../../lib/meals'
import type { SavedMeal } from '../../lib/types'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconBack, IconHeart, IconList, IconPencil, IconTrash } from '../icons'
import { MacroHeader } from './FoodDetail'
import { t } from '../../i18n'
import { NumInput } from '../Numpad'

const amountText = (qty: number, unit: string, unitGrams: number) =>
  unit === 'g' ? `${fmt1(qty)} g` : unit === 'ml' ? `${fmt1(qty)} ml` : `${fmt1(qty)} ${portionLabel(unit)} (${fmt0(qty * unitGrams)} g)`

/** Amount of one meal item while editing; saved when the field is left (typed or via the numpad). */
function QtyField({ qty, name, unit, onCommit }: { qty: number; name: string; unit: string; onCommit(q: number): void }) {
  const [v, setV] = useState(String(qty))
  return (
    <NumInput
      className="field !w-20 !py-1 text-right tabular-nums"
      value={v}
      onChange={setV}
      aria-label={`Amount ${name}`}
      label={name}
      unit={unit}
      onFocus={(e) => e.target.select()}
      onBlur={() => {
        const q = parseNum(v)
        if (q != null && q > 0 && q !== qty) onCommit(q)
        else setV(String(qty))
      }}
    />
  )
}

/** Page of a saved meal in the drawer: what's in it, totals, rename / favorite / delete, add or log. */
export function MealDetail({ meal, onBack, onAdd, onLog }: { meal: SavedMeal; onBack(): void; onAdd(): void; onLog(): void }) {
  const catalog = useStore((s) => s.foods)
  const { saveMeal, deleteMeal } = useStore.getState()
  const [renaming, setRenaming] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(meal.name)
  const totals = mealTotals(meal, catalog)
  const { parts, missing } = mealToParts(meal, catalog)

  const actions = [
    { label: t('Rename'), Icon: IconPencil, pressed: renaming, run: () => setRenaming((r) => !r) },
    { label: t('Edit foods'), Icon: IconList, pressed: editing, run: () => setEditing((v) => !v) },
    {
      label: t('Favorite'),
      Icon: IconHeart,
      pressed: !!meal.favorite,
      run: () => saveMeal({ ...meal, favorite: !meal.favorite }),
    },
    {
      label: t('Delete'),
      Icon: IconTrash,
      pressed: false,
      run: () => {
        undoable(t('{name} deleted', { name: meal.name }), () => deleteMeal(meal.id))
        useUI.getState().set({ drawerMealId: null })
      },
    },
  ]

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2 px-2 pt-2">
        <button className="rounded-full p-2" onClick={onBack} aria-label={t('Back to search')}>
          <IconBack />
        </button>
        <h3 className="flex-1 truncate pr-8 text-center text-section font-semibold">{meal.name}</h3>
      </div>
      <div className="px-5 pt-4">
        <MacroHeader core={totals} />
      </div>

      <div className="mt-4 flex gap-1 px-3">
        {actions.map(({ label, Icon, pressed, run }) => (
          <button key={label} onClick={run} aria-pressed={pressed} className="flex w-[74px] flex-col items-center gap-1.5 text-label">
            <span className={`grid h-12 w-12 place-items-center rounded-control ${pressed ? 'chip-selected' : 'bg-surface-2'}`}>
              <Icon width={20} height={20} />
            </span>
            {label}
          </button>
        ))}
      </div>

      {renaming && (
        <form
          className="mx-5 mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim()) return
            saveMeal({ ...meal, name: name.trim() })
            setRenaming(false)
          }}
        >
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label={t('Meal name')} autoFocus />
          <button type="submit" className="btn">
            {t('Save')}
          </button>
        </form>
      )}

      <section className="mt-5 px-5 pb-6">
        <h4 className="mb-1 text-section font-semibold">
          {meal.items.length} {meal.items.length === 1 ? 'food' : 'foods'}
        </h4>
        <ul className="divide-y divide-line text-body">
          {parts.map((p) => (
            <li key={p.food.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 flex-1 truncate">{p.food.name}</span>
              {editing ? (
                <>
                  <QtyField
                    qty={p.qty}
                    name={p.food.name}
                    unit={p.portion.label === 'g' ? 'g' : portionLabel(p.portion.label)}
                    onCommit={(q) => saveMeal(withItemQty(meal, p.food.id, q))}
                  />
                  <span className="w-14 shrink-0 truncate text-label text-muted">{p.portion.label === 'g' ? 'g' : portionLabel(p.portion.label)}</span>
                  <button className="p-1 text-muted" aria-label={`Remove ${p.food.name}`} onClick={() => saveMeal(withItemQty(meal, p.food.id, 0))}>
                    <IconTrash width={16} height={16} />
                  </button>
                </>
              ) : (
                <span className="shrink-0 tabular-nums text-muted">{amountText(p.qty, p.portion.label, p.portion.grams)}</span>
              )}
            </li>
          ))}
          {missing.map((n) => (
            <li key={n} className="flex justify-between gap-3 py-2 text-muted">
              <span className="truncate">{n}</span>
              <span className="shrink-0 text-label">no longer in your foods</span>
            </li>
          ))}
        </ul>
        {meal.logCount > 0 && (
          <p className="mt-2 text-label text-muted">
            Used {meal.logCount}× {meal.lastLogged ? `· last on ${formatDate(meal.lastLogged, 'medium')}` : ''}
          </p>
        )}
      </section>

      <div className="pb-safe sticky bottom-0 mt-auto grid grid-cols-2 gap-2 border-t border-line bg-surface px-4 py-3">
        <button className="btn !rounded-control !py-3" disabled={!parts.length} onClick={onAdd}>
          {t('Add to Plate')}
        </button>
        <button className="btn btn-primary !rounded-control !py-3" disabled={!parts.length} onClick={onLog}>
          {t('Log')}
        </button>
      </div>
    </div>
  )
}
