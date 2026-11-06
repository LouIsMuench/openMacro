import { useMemo, useState } from 'react'
import { IconTrash } from '../components/icons'
import { Segmented } from '../components/Segmented'
import { findDuplicates, isEdited } from '../lib/foodEdits'
import { searchFoods } from '../lib/foodLog'
import { fmt0 } from '../lib/format'
import { searchMeals } from '../lib/meals'
import type { FoodItem } from '../lib/types'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'

type Kind = 'foods' | 'recipes' | 'meals'

const SOURCE: Record<NonNullable<FoodItem['source']>, string> = {
  TrackerApp: 'TrackerApp',
  custom: 'Custom',
  recipe: 'Recipe',
  openfoodfacts: 'Open Food Facts',
}

/**
 * More → Foods & Recipes: everything in your catalog in one list – search, merge duplicates, delete.
 * Every change can be undone from the toast; logged entries always keep their values.
 */
export function FoodManager() {
  const foods = useStore((s) => s.foods)
  const meals = useStore((s) => s.meals)
  const [kind, setKind] = useState<Kind>('foods')
  const [query, setQuery] = useState('')
  // Large imported catalogs: render in pages.
  const [limit, setLimit] = useState(100)
  const { deleteFood, deleteMeal, mergeFoods } = useStore.getState()

  const pool = useMemo(() => foods.filter((f) => !f.isQuickAdd && (kind === 'recipes' ? f.source === 'recipe' : f.source !== 'recipe')), [foods, kind])
  const list = useMemo(() => (query.trim() ? searchFoods(pool, query, 500) : [...pool].sort((a, b) => a.name.localeCompare(b.name))), [pool, query])
  const dupes = useMemo(() => findDuplicates(pool), [pool])
  const mealList = useMemo(() => (query.trim() ? searchMeals(meals, query) : [...meals].sort((a, b) => a.name.localeCompare(b.name))), [meals, query])

  const mergeGroup = (group: FoodItem[]) => {
    const [keep, ...rest] = group
    undoable(`Merged ${rest.length + 1} × “${keep.name}”`, () => {
      for (const f of rest) mergeFoods(keep.id, f.id)
    })
  }

  return (
    <>
      <Segmented
        label="Show"
        className="mx-auto"
        value={kind}
        onChange={(k) => {
          setKind(k)
          setQuery('')
          setLimit(100)
        }}
        options={[
          ['foods', `Foods ${foods.filter((f) => !f.isQuickAdd && f.source !== 'recipe').length}`],
          ['recipes', `Recipes ${foods.filter((f) => f.source === 'recipe').length}`],
          ['meals', `Meals ${meals.length}`],
        ]}
      />
      <input
        className="field"
        type="search"
        placeholder={`Search ${kind}…`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={`Search ${kind}`}
      />

      {kind !== 'meals' && dupes.length > 0 && !query.trim() && (
        <section className="rounded-2xl bg-surface p-4" aria-label="Possible duplicates">
          <h3 className="font-semibold">Possible duplicates</h3>
          <p className="mb-2 text-xs text-muted">Same name and brand. Merging keeps the most used one; logged entries, meals and recipes then point to it.</p>
          <ul className="divide-y divide-line">
            {dupes.map((g) => (
              <li key={g[0].id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">
                    {g[0].name}
                    {g[0].brand ? <span className="text-muted"> · {g[0].brand}</span> : ''}
                  </div>
                  <div className="text-xs text-muted">
                    {g.length} items · {g.map((f) => `${f.logCount}×`).join(' / ')} used
                  </div>
                </div>
                <button className="btn !px-3 !py-1.5 text-sm" onClick={() => mergeGroup(g)}>
                  Merge
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="divide-y divide-line rounded-2xl bg-surface">
        {kind === 'meals' ? (
          mealList.length ? (
            mealList.map((m) => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px]">{m.name}</div>
                  <div className="text-xs text-muted">
                    {m.items.length} {m.items.length === 1 ? 'food' : 'foods'} · logged {m.logCount}×
                  </div>
                </div>
                <button className="p-2 text-muted" aria-label={`Delete ${m.name}`} onClick={() => undoable(`“${m.name}” deleted`, () => deleteMeal(m.id))}>
                  <IconTrash width={18} height={18} />
                </button>
              </div>
            ))
          ) : (
            <p className="p-4 text-sm text-muted">No saved meals{query ? ' found' : ' yet'}.</p>
          )
        ) : list.length ? (
          list.slice(0, limit).map((f) => (
            <div key={f.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px]">
                  {f.name}
                  {f.brand ? <span className="text-muted"> · {f.brand}</span> : ''}
                </div>
                <div className="truncate text-xs text-muted">
                  {fmt0(f.per100g?.calories)} kcal/100 g · {f.source ? SOURCE[f.source] : 'Food'} · used {f.logCount}×{isEdited(f) ? ' · edited' : ''}
                  {f.favorite ? ' · ★' : ''}
                </div>
              </div>
              <button className="p-2 text-muted" aria-label={`Delete ${f.name}`} onClick={() => undoable(`“${f.name}” deleted`, () => deleteFood(f.id))}>
                <IconTrash width={18} height={18} />
              </button>
            </div>
          ))
        ) : (
          <p className="p-4 text-sm text-muted">Nothing {query ? 'found' : 'here yet'}.</p>
        )}
      </section>
      {kind !== 'meals' && list.length > limit && (
        <button className="btn w-full" onClick={() => setLimit(limit + 100)}>
          Show more ({list.length - limit} left)
        </button>
      )}
      <p className="px-1 text-xs text-muted">Deleting removes an item from search; days you already logged keep their values.</p>
    </>
  )
}
