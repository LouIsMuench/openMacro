import { useState } from 'react'
import { portionLabel } from '../../lib/foodLog'
import { fmt0, fmt1, formatDate, parseNum } from '../../lib/format'
import { mealToParts, mealTotals, withItemQty } from '../../lib/meals'
import type { SavedMeal } from '../../lib/types'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconHeart, IconList, IconPencil, IconTrash } from '../icons'
import { MacroHeader } from './FoodDetail'
import { t, tn } from '../../i18n'
import { NumInput } from '../Numpad'
import { IconButton } from '../ui/IconButton'
import { NameForm } from '../ui/NameForm'

const amountText = (qty: number, unit: string, unitGrams: number) =>
  unit === 'g' ? `${fmt1(qty)} g` : unit === 'ml' ? `${fmt1(qty)} ml` : `${fmt1(qty)} ${portionLabel(unit)} (${fmt0(qty * unitGrams)} g)`

/** Amount of one meal item while editing; saved when the field is left (typed or via the numpad). */
function QtyField({ qty, name, unit, onCommit }: { qty: number; name: string; unit: string; onCommit(q: number): void }) {
  const [v, setV] = useState(String(qty))
  return (
    <NumInput
      className="field min-h-11 !w-20 !py-1 text-right tabular-nums"
      value={v}
      onChange={setV}
      aria-label={t('Amount {name}', { name })}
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

/**
 * Page of a saved meal in the drawer: what's in it, totals, rename / favorite / delete, add or log. Its "‹" sits in the
 * sheet header. Every change can be undone from the toast.
 */
export function MealDetail({ meal, onAdd, onLog, withPlate = false }: { meal: SavedMeal; onAdd(): void; onLog(): void; withPlate?: boolean }) {
  const catalog = useStore((s) => s.foods)
  const { saveMeal, deleteMeal } = useStore.getState()
  const [renaming, setRenaming] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(meal.name)
  const totals = mealTotals(meal, catalog)
  const { parts, missing } = mealToParts(meal, catalog)

  const actions = [
    {
      label: t('Rename'),
      Icon: IconPencil,
      pressed: renaming,
      run: () => {
        setName(meal.name)
        setRenaming((r) => !r)
      },
    },
    { label: t('Edit foods'), Icon: IconList, pressed: editing, run: () => setEditing((v) => !v) },
    {
      label: t('Favorite'),
      Icon: IconHeart,
      pressed: !!meal.favorite,
      run: () => undoable(meal.favorite ? t('Removed from favorites') : t('Added to favorites'), () => saveMeal({ ...meal, favorite: !meal.favorite })),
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
      <h3 className="truncate px-4 pt-1 text-section font-semibold">{meal.name}</h3>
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
        <NameForm
          className="mx-5 mt-3"
          disableWhenEmpty={false}
          value={name}
          onChange={setName}
          onSubmit={(n) => {
            undoable(t('Saved'), () => saveMeal({ ...meal, name: n }))
            setRenaming(false)
          }}
        />
      )}

      <section className="mt-5 px-5 pb-6">
        <h4 className="mb-1 text-section font-semibold">{tn(meal.items.length, '{n} food', '{n} foods')}</h4>
        <ul className="divide-y divide-line text-body">
          {parts.map((p) => (
            <li key={p.food.id} className="flex min-h-11 items-center justify-between gap-3 py-1">
              <span className="min-w-0 flex-1 truncate">{p.food.name}</span>
              {editing ? (
                <>
                  <QtyField
                    // Keyed on the amount, so an undone change shows the restored value.
                    key={p.qty}
                    qty={p.qty}
                    name={p.food.name}
                    unit={p.portion.label === 'g' ? 'g' : portionLabel(p.portion.label)}
                    onCommit={(q) => undoable(t('Saved'), () => saveMeal(withItemQty(meal, p.food.id, q)))}
                  />
                  <span className="w-14 shrink-0 truncate text-label text-muted">{p.portion.label === 'g' ? 'g' : portionLabel(p.portion.label)}</span>
                  <IconButton
                    label={t('Remove {name}', { name: p.food.name })}
                    onClick={() => undoable(t('{name} removed', { name: p.food.name }), () => saveMeal(withItemQty(meal, p.food.id, 0)))}
                  >
                    <IconTrash width={20} height={20} />
                  </IconButton>
                </>
              ) : (
                <span className="shrink-0 tabular-nums text-muted">{amountText(p.qty, p.portion.label, p.portion.grams)}</span>
              )}
            </li>
          ))}
          {missing.map((n) => (
            <li key={n} className="flex justify-between gap-3 py-2 text-muted">
              <span className="truncate">{n}</span>
              <span className="shrink-0 text-label">{t('no longer in your foods')}</span>
            </li>
          ))}
        </ul>
        {meal.logCount > 0 && (
          <p className="mt-2 text-label text-muted">
            {meal.lastLogged
              ? t('Used {n}× · last on {date}', { n: meal.logCount, date: formatDate(meal.lastLogged, 'medium') })
              : t('Used {n}×', { n: meal.logCount })}
          </p>
        )}
      </section>

      {/* With a plate, its footer below holds the one primary button. */}
      <div className="pb-safe sticky bottom-0 mt-auto grid grid-cols-2 gap-2 border-t border-line bg-surface px-4 py-3">
        <button className="btn !rounded-control !py-3" disabled={!parts.length} onClick={onAdd}>
          {t('Add to Plate')}
        </button>
        <button className={`btn ${withPlate ? '' : 'btn-primary'} !rounded-control !py-3`} disabled={!parts.length} onClick={onLog}>
          {t('Log')}
        </button>
      </div>
    </div>
  )
}
