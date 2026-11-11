import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { todayISO } from '../../lib/dates'
import { defaultAmount, formatEntryAmount, nutrientsForGrams, searchFoods } from '../../lib/foodLog'
import { eu, fmt0, fmtE } from '../../lib/format'
import { findByBarcode, searchOffProducts, type OffSearch } from '../../lib/openFoodFacts'
import { mealTotals, searchMeals } from '../../lib/meals'
import type { Suggestion } from '../../lib/suggestions'
import type { FoodItem, Portion, SavedMeal } from '../../lib/types'
import { useStore } from '../../store/useStore'
import { IconCheck, IconPlus, IconSearch, IconStar } from '../icons'
import { Notice } from '../ui/Notice'
import { useOnline } from '../../store/online'
import { t, tn } from '../../i18n'

function FoodRow({
  food: f,
  picked,
  onPick,
  onOpen,
  badge,
  amount: chosen,
}: {
  food: FoodItem
  picked?: boolean
  onPick(): void
  onOpen?(): void
  badge?: string
  /** Amount to show (and add) instead of the food's default, e.g. the usual amount at this hour. */
  amount?: { qty: number; portion: Portion }
}) {
  const { amount, portion } = chosen ? { amount: chosen.qty, portion: chosen.portion } : defaultAmount(f)
  const n = nutrientsForGrams(f.per100g!, amount * portion.grams)
  const amountText = formatEntryAmount({ servingSize: portion.label, servingQty: amount, servingWeightG: portion.grams })
  const plus = (
    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${picked ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted'}`}>
      {picked ? <IconCheck width={16} height={16} /> : <IconPlus width={16} height={16} />}
    </span>
  )
  // With details: row → detail page, "+" → straight onto the plate. Without: the whole row adds.
  return (
    <li className="flex items-center gap-1 rounded-control active:bg-surface-2">
      <button onClick={onOpen ?? onPick} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left">
        <div className="min-w-0 flex-1">
          <div className="truncate text-body">
            {f.name}
            {f.source === 'recipe' && <span className="ml-1 text-micro text-muted">{t('Recipe')}</span>}
            {badge && <span className="ml-1 text-micro text-muted">{badge}</span>}
          </div>
          <div className="truncate text-label text-muted">
            {f.brand ? `${f.brand} · ` : ''}
            {amountText} · {fmtE(n.calories)} {eu()} ·{' '}
            <span className="text-protein">
              {fmt0(n.protein)}
              {t('P')}
            </span>{' '}
            <span className="text-carbs">
              {fmt0(n.carbs)}
              {t('C')}
            </span>{' '}
            <span className="text-fat">
              {fmt0(n.fat)}
              {t('F')}
            </span>
            {f.logCount > 0 && ` · ${f.logCount}×`}
          </div>
        </div>
        {!onOpen && plus}
      </button>
      {onOpen && (
        <button onClick={onPick} className="px-2 py-2" aria-label={t('Add {name} to plate', { name: f.name })}>
          {plus}
        </button>
      )}
    </li>
  )
}

/**
 * Instant search over the local catalog (most-logged first) plus an explicit Open Food Facts
 * full-text search. Picked online products are cached into the local catalog (IndexedDB).
 */
export function CatalogSearch({
  onPick,
  onOpen,
  onOpenMeal,
  onAddMeal,
  suggestions = [],
  suggestLabel,
  onPickSuggestion,
  hour,
  yesterday,
  inPlate,
  onCreateFood,
  onCreateRecipe,
  autoFocus = true,
  recipesOnly = false,
}: {
  onPick(food: FoodItem): void
  /** Optional: saved meals are listed above the foods (tap → meal page, "+" → onto the plate). */
  onOpenMeal?(meal: SavedMeal): void
  onAddMeal?(meal: SavedMeal): void
  /** Shown while the search is empty: foods usually eaten at this hour, and "same as yesterday". */
  suggestions?: Suggestion[]
  suggestLabel?: string
  onPickSuggestion?(s: Suggestion): void
  yesterday?: { label: string; count: number; kcal: number; onCopy(): void }
  /** Hour being logged: meals usually eaten then come first. */
  hour?: number | null
  /** Optional: tapping a row opens the food's detail page ("+" still adds directly). */
  onOpen?(food: FoodItem): void
  inPlate?: Set<string>
  onCreateFood?(): void
  onCreateRecipe?(): void
  autoFocus?: boolean
  /** "Rezepte" shortcut: only own recipes, no online search. */
  recipesOnly?: boolean
}) {
  const foods = useStore((s) => s.foods)
  const meals = useStore((s) => s.meals)
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query)
  const mealHits = useMemo(
    () => (onOpenMeal && !recipesOnly ? searchMeals(meals, q, hour ?? undefined).slice(0, q.trim() ? 20 : 5) : []),
    [meals, q, onOpenMeal, recipesOnly, hour],
  )
  const results = useMemo(() => searchFoods(recipesOnly ? foods.filter((f) => f.source === 'recipe') : foods, q, 60), [foods, q, recipesOnly])
  const [online, setOnline] = useState<
    { query: string; state: 'loading' } | { query: string; state: 'done'; result: OffSearch; page: number; loadingMore?: boolean; moreError?: string } | null
  >(null)
  const localCount = foods.filter((f) => !f.isQuickAdd).length
  const canSearchOnline = !recipesOnly && query.trim().length >= 2
  const isOnline = useOnline()

  // A new query invalidates old online results (the user re-triggers explicitly — OFF rate limits searches).
  useEffect(() => {
    if (online && online.query !== query.trim()) setOnline(null)
  }, [query, online])

  async function searchOnline() {
    const term = query.trim()
    if (term.length < 2 || online?.state === 'loading' || !navigator.onLine) return
    setOnline({ query: term, state: 'loading' })
    const result = await searchOffProducts(term, todayISO())
    setOnline({ query: term, state: 'done', result, page: 1 })
  }

  /** Next page of online results, appended (OFF rate limit: only on tap). */
  async function loadMore() {
    if (online?.state !== 'done' || online.result.status !== 'ok' || online.loadingMore) return
    const prev = online
    const ok = prev.result as Extract<OffSearch, { status: 'ok' }>
    setOnline({ ...prev, loadingMore: true, moreError: undefined })
    const next = await searchOffProducts(prev.query, todayISO(), { page: prev.page + 1 })
    setOnline((cur) => {
      if (!cur || cur.query !== prev.query || cur.state !== 'done') return cur
      if (next.status !== 'ok') return { ...prev, loadingMore: false, moreError: next.error }
      const seen = new Set(ok.foods.map((f) => f.id))
      return {
        ...prev,
        page: prev.page + 1,
        loadingMore: false,
        result: { status: 'ok', more: next.more, foods: [...ok.foods, ...next.foods.filter((f) => !seen.has(f.id))] },
      }
    })
  }

  /** Online products are cached into the catalog first (saveFood merges by barcode, keeping id & usage). */
  function cacheOnline(food: FoodItem): FoodItem {
    useStore.getState().saveFood(food, { refresh: true })
    return (food.barcode && findByBarcode(useStore.getState().foods, food.barcode)) || food
  }

  const knownBarcodes = new Set(results.map((f) => f.barcode).filter(Boolean))

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 space-y-2 bg-surface p-4 pb-2">
        <form
          className="relative"
          onSubmit={(e) => {
            e.preventDefault()
            void searchOnline()
          }}
        >
          <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" width={20} height={20} />
          <input
            className="field !pl-9"
            type="search"
            enterKeyHint="search"
            placeholder={localCount ? tn(localCount, 'Search {n} food…', 'Search {n} foods…') : t('Search foods…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus={autoFocus}
          />
        </form>
        {(onCreateFood || onCreateRecipe) && (
          <div className="grid grid-cols-2 gap-2">
            {onCreateFood && (
              <button className="btn !py-1.5 text-body" onClick={onCreateFood}>
                <IconPlus width={16} height={16} />
                {t('Food')}
              </button>
            )}
            {onCreateRecipe && (
              <button className="btn !py-1.5 text-body" onClick={onCreateRecipe}>
                <IconPlus width={16} height={16} />
                {t('Recipe')}
              </button>
            )}
          </div>
        )}
      </div>

      {!query.trim() && !recipesOnly && yesterday && yesterday.count > 0 && (
        <div className="px-4 pb-1">
          <button
            className="flex w-full items-center justify-between rounded-control bg-surface-2 px-3 py-2.5 text-left text-body active:bg-surface-3"
            onClick={yesterday.onCopy}
          >
            <span>{yesterday.label}</span>
            <span className="text-label tabular-nums text-muted">
              {yesterday.count} {yesterday.count === 1 ? 'entry' : 'entries'} · {fmtE(yesterday.kcal)} {eu()}
            </span>
          </button>
        </div>
      )}
      {!query.trim() && !recipesOnly && suggestions.length > 0 && (
        <>
          <h3 className="px-4 pt-1 text-micro uppercase tracking-wide text-muted">{suggestLabel ?? t('Suggested')}</h3>
          <ul className="px-2">
            {suggestions.map((sg) => (
              <FoodRow
                key={sg.food.id}
                food={sg.food}
                amount={sg}
                picked={inPlate?.has(sg.food.id)}
                onPick={() => (onPickSuggestion ? onPickSuggestion(sg) : onPick(sg.food))}
                onOpen={onOpen && (() => onOpen(sg.food))}
              />
            ))}
          </ul>
        </>
      )}

      {mealHits.length > 0 && (
        <>
          <h3 className="px-4 pt-1 text-micro uppercase tracking-wide text-muted">{t('Meals')}</h3>
          <ul className="px-2">
            {mealHits.map((m) => {
              const mt = mealTotals(m, foods)
              return (
                <li key={m.id} className="flex items-center gap-1 rounded-control active:bg-surface-2">
                  <button onClick={() => onOpenMeal?.(m)} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-body">
                        {m.name}
                        {m.favorite && <IconStar width={16} height={16} className="mb-0.5 ml-1 inline text-muted" />}
                      </div>
                      <div className="truncate text-label text-muted">
                        {tn(m.items.length, '{n} food', '{n} foods')} · {fmtE(mt.calories)} {eu()} ·{' '}
                        <span className="text-protein">
                          {fmt0(mt.protein)}
                          {t('P')}
                        </span>{' '}
                        <span className="text-carbs">
                          {fmt0(mt.carbs)}
                          {t('C')}
                        </span>{' '}
                        <span className="text-fat">
                          {fmt0(mt.fat)}
                          {t('F')}
                        </span>
                      </div>
                    </div>
                  </button>
                  {onAddMeal && (
                    <button onClick={() => onAddMeal(m)} className="px-2 py-2" aria-label={t('Add meal {name} to plate', { name: m.name })}>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
                        <IconPlus width={16} height={16} />
                      </span>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      {(results.length > 0 || !canSearchOnline) && (
        <>
          {(canSearchOnline || mealHits.length > 0) && <h3 className="px-4 pt-1 text-micro uppercase tracking-wide text-muted">{t('Your Catalog')}</h3>}
          <ul className="px-2">
            {(query.trim() ? results : results.filter((f) => !suggestions.some((sg) => sg.food.id === f.id))).map((f) => (
              <FoodRow key={f.id} food={f} picked={inPlate?.has(f.id)} onPick={() => onPick(f)} onOpen={onOpen && (() => onOpen(f))} />
            ))}
          </ul>
        </>
      )}
      {!results.length && !canSearchOnline && (
        <p className="px-6 pb-2 text-center text-label text-muted">
          {recipesOnly
            ? t('No recipes yet – create a new recipe above.')
            : localCount
              ? t('Nothing found.')
              : t('Your catalog is still empty. Type a name and search Open Food Facts online, scan a barcode or create a custom food.')}
        </p>
      )}

      {canSearchOnline && (
        <div className="px-2 pb-4">
          <h3 className="px-2 pt-3 text-micro uppercase tracking-wide text-muted">Open Food Facts</h3>
          {online?.state === 'done' && online.result.status === 'ok' ? (
            online.result.foods.length ? (
              <ul>
                {online.result.foods.map((f) => (
                  <FoodRow
                    key={f.id}
                    food={f}
                    badge={knownBarcodes.has(f.barcode) ? 'in catalog' : undefined}
                    picked={inPlate?.has(f.id) || (!!f.barcode && [...(inPlate ?? [])].some((id) => findByBarcode(foods, f.barcode!)?.id === id))}
                    onPick={() => onPick(cacheOnline(f))}
                    onOpen={onOpen && (() => onOpen(cacheOnline(f)))}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-2 py-3 text-label text-muted">{t('No products with nutrition data found for “{q}”.', { q: online.query })}</p>
            )
          ) : null}
          {online?.state === 'done' && online.result.status === 'ok' ? (
            online.result.more && (
              <>
                {online.loadingMore && <LoadingRows />}
                {online.moreError && !online.loadingMore && <OnlineError onRetry={() => void loadMore()} />}
                {!online.moreError && (
                  <button className="btn mt-1 w-full" onClick={() => void loadMore()} disabled={online.loadingMore || !isOnline}>
                    {isOnline ? t('Load more') : t('Offline – your catalog only')}
                  </button>
                )}
              </>
            )
          ) : online?.state === 'loading' ? (
            <LoadingRows />
          ) : online?.state === 'done' && online.result.status === 'error' && isOnline ? (
            <OnlineError onRetry={() => void searchOnline()} />
          ) : (
            <button className="btn mt-1 w-full" onClick={() => void searchOnline()} disabled={!isOnline}>
              {isOnline && <IconSearch width={16} height={16} />}
              {isOnline ? t('Search “{q}” online', { q: query.trim() }) : t('Offline – your catalog only')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Three grey placeholder rows while the online search loads ([X-02]); the status text is for screen readers. */
function LoadingRows() {
  return (
    <div className="space-y-2 px-2 py-2">
      <p role="status" className="sr-only">
        {t('Searching …')}
      </p>
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="h-12 animate-pulse rounded-control bg-surface-2" />
      ))}
    </div>
  )
}

/** Plain-language error of the online search with one retry button (no raw message, [X-03]). */
function OnlineError({ onRetry }: { onRetry(): void }) {
  return (
    <Notice className="mt-1">
      <p>{t('The online search did not answer. Try again.')}</p>
      <button className="btn mt-2" onClick={onRetry}>
        {t('Try again')}
      </button>
    </Notice>
  )
}
