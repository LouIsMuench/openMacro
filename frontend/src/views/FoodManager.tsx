import { useMemo, useState } from 'react'
import { IconStar, IconTrash } from '../components/icons'
import { Segmented } from '../components/Segmented'
import { IconButton } from '../components/ui/IconButton'
import { findDuplicates, isEdited } from '../lib/foodEdits'
import { searchFoods } from '../lib/foodLog'
import { errorText, eu, fmtE } from '../lib/format'
import { searchMeals } from '../lib/meals'
import type { FoodItem } from '../lib/types'
import { reportError, runReported } from '../store/errorLog'
import { importFoodPack, shareFoodPack } from '../store/foodPack'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'
import { t, tn, type TKey } from '../i18n'

type Kind = 'foods' | 'recipes' | 'meals'

const SOURCE: Record<NonNullable<FoodItem['source']>, TKey> = {
  imported: 'Imported',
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

  // Own foods and recipes, split once: the lists and the counts on the switch come from here.
  const catalog = useMemo(() => {
    const own = foods.filter((f) => !f.isQuickAdd)
    return { foods: own.filter((f) => f.source !== 'recipe'), recipes: own.filter((f) => f.source === 'recipe') }
  }, [foods])
  const pool = kind === 'recipes' ? catalog.recipes : catalog.foods
  const list = useMemo(() => (query.trim() ? searchFoods(pool, query, 500) : [...pool].sort((a, b) => a.name.localeCompare(b.name))), [pool, query])
  const dupes = useMemo(() => findDuplicates(pool), [pool])
  const mealList = useMemo(() => (query.trim() ? searchMeals(meals, query) : [...meals].sort((a, b) => a.name.localeCompare(b.name))), [meals, query])

  const mergeGroup = (group: FoodItem[]) => {
    const [keep, ...rest] = group
    undoable(t('Merged {n} × “{name}”', { n: rest.length + 1, name: keep.name }), () => {
      for (const f of rest) mergeFoods(keep.id, f.id)
    })
  }

  return (
    <>
      <Segmented
        label={t('Show')}
        className="mx-auto"
        value={kind}
        onChange={(k) => {
          setKind(k)
          setQuery('')
          setLimit(100)
        }}
        options={[
          ['foods', `${t('Foods')} ${catalog.foods.length}`],
          ['recipes', `${t('Recipes')} ${catalog.recipes.length}`],
          ['meals', `${t('Meals')} ${meals.length}`],
        ]}
      />
      <input
        className="field"
        type="search"
        placeholder={t(kind === 'meals' ? 'Search meals…' : kind === 'recipes' ? 'Search recipes…' : 'Search foods…')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t(kind === 'meals' ? 'Search meals' : kind === 'recipes' ? 'Search recipes' : 'Search foods')}
      />

      {kind !== 'meals' && dupes.length > 0 && !query.trim() && (
        <section className="rounded-card bg-surface p-4" aria-label={t('Possible duplicates')}>
          <h3 className="font-semibold">{t('Possible duplicates')}</h3>
          <p className="mb-2 text-label text-muted">
            {t('Same name and brand. Merging keeps the most used one; logged entries, meals and recipes then point to it.')}
          </p>
          <ul className="divide-y divide-line">
            {dupes.map((g) => (
              <li key={g[0].id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body">
                    {g[0].name}
                    {g[0].brand ? <span className="text-muted"> · {g[0].brand}</span> : ''}
                  </div>
                  <div className="text-label text-muted">{t('{n} items · {uses} used', { n: g.length, uses: g.map((f) => `${f.logCount}×`).join(' / ') })}</div>
                </div>
                <button className="btn min-h-11 !px-3 !py-1.5 text-body" onClick={() => mergeGroup(g)}>
                  {t('Merge')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="divide-y divide-line rounded-card bg-surface">
        {kind === 'meals' ? (
          mealList.length ? (
            mealList.map((m) => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body">{m.name}</div>
                  <div className="text-label text-muted">
                    {tn(m.items.length, '{n} food', '{n} foods')} · {t('logged {n}×', { n: m.logCount })}
                  </div>
                </div>
                <IconButton
                  label={t('Delete {name}', { name: m.name })}
                  className="!bg-transparent text-muted"
                  onClick={() => undoable(t('{name} deleted', { name: m.name }), () => deleteMeal(m.id))}
                >
                  <IconTrash width={20} height={20} />
                </IconButton>
              </div>
            ))
          ) : (
            <p className="p-4 text-label text-muted">{query ? t('No saved meals found.') : t('No saved meals yet.')}</p>
          )
        ) : list.length ? (
          list.slice(0, limit).map((f) => (
            <div key={f.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-body">
                  {f.name}
                  {f.brand ? <span className="text-muted"> · {f.brand}</span> : ''}
                </div>
                <div className="truncate text-label text-muted">
                  {fmtE(f.per100g?.calories)} {eu()}/100 g · {t(f.source ? SOURCE[f.source] : 'Food')} · {t('used {n}×', { n: f.logCount })}
                  {isEdited(f) ? ` · ${t('edited')}` : ''}
                  {f.favorite && (
                    <>
                      {' · '}
                      <IconStar width={16} height={16} className="mb-0.5 inline" />
                      <span className="sr-only">{t('Favorite')}</span>
                    </>
                  )}
                </div>
              </div>
              <IconButton
                label={t('Delete {name}', { name: f.name })}
                className="!bg-transparent text-muted"
                onClick={() => undoable(t('{name} deleted', { name: f.name }), () => deleteFood(f.id))}
              >
                <IconTrash width={20} height={20} />
              </IconButton>
            </div>
          ))
        ) : (
          <p className="p-4 text-label text-muted">{query ? t('Nothing found.') : t('Nothing here yet.')}</p>
        )}
      </section>
      {kind !== 'meals' && list.length > limit && (
        <button className="btn w-full" onClick={() => setLimit(limit + 100)}>
          {t('Show more ({n} left)', { n: list.length - limit })}
        </button>
      )}
      {kind !== 'meals' && (
        <section className="rounded-card bg-surface p-4" aria-label={t('Share foods')}>
          <h3 className="font-semibold">{t('Share foods')}</h3>
          <p className="mb-2 text-label text-muted">
            {t(
              'Sends the list above as a file – a recipe brings its ingredients. A file you receive adds what you do not have yet; your own entries stay as they are.',
            )}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn" disabled={!list.length} onClick={() => runReported(shareFoodPack(list), t('Sharing failed'))}>
              {tn(list.length, 'Share {n} item…', 'Share {n} items…')}
            </button>
            <label className="btn relative cursor-pointer">
              {t('Import from file')}
              <input
                type="file"
                accept="application/json,.json"
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label={t('Import from file')}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  try {
                    importFoodPack(JSON.parse(await file.text()))
                  } catch (err) {
                    reportError(err, errorText(err))
                  }
                }}
              />
            </label>
          </div>
        </section>
      )}
      <p className="px-1 text-label text-muted">{t('Deleting removes an item from search; days you already logged keep their values.')}</p>
    </>
  )
}
