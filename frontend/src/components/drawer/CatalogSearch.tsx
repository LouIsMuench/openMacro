import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { todayISO } from '../../lib/dates'
import { defaultAmount, formatEntryAmount, hourToTime, nutrientsForGrams, searchFoods } from '../../lib/foodLog'
import { eu, fmtE } from '../../lib/format'
import { findByBarcode, searchOffProducts, type OffSearch } from '../../lib/openFoodFacts'
import { mealTotals, searchMeals } from '../../lib/meals'
import type { Fit } from '../../lib/fits'
import type { Suggestion } from '../../lib/suggestions'
import type { FoodItem, Portion, SavedMeal } from '../../lib/types'
import { useStore } from '../../store/useStore'
import { IconBarcode, IconBolt, IconCheck, IconDescribe, IconPlus, IconSearch, IconStar } from '../icons'
import { Chip } from '../ui/Chip'
import { EmptyState } from '../ui/EmptyState'
import { MacroLine } from '../ui/MacroLine'
import { Notice } from '../ui/Notice'
import { useOnline } from '../../store/online'
import { t, tn, type TKey } from '../../i18n'
import { cacheOnlineFood } from './onlineFood'

/** Filter chips under the search field ([E-03]). */
export type CatalogFilter = 'all' | 'favorites' | 'meals' | 'recipes'
const FILTERS: { id: CatalogFilter; label: TKey }[] = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'meals', label: 'Meals' },
  { id: 'recipes', label: 'Recipes' },
]

const HEADING = 'px-4 pt-3 pb-1 text-micro uppercase tracking-wide text-muted'

/**
 * Round 44 px "+" that turns into a selected "✓" while the food is on the plate ([E-08]). With `onClick` it is its own
 * button, without it only the mark inside a row button (hidden from screen readers).
 */
function PlateMark({ picked = false, onClick, label, pressed }: { picked?: boolean; onClick?(): void; label?: string; pressed?: boolean }) {
  const look = `grid h-11 w-11 shrink-0 place-items-center rounded-full ${picked ? 'border-[1.5px] border-accent bg-select text-accent' : 'bg-surface-2'}`
  const icon = picked ? <IconCheck width={20} height={20} /> : <IconPlus width={20} height={20} />
  if (!onClick)
    return (
      <span aria-hidden className={look}>
        {icon}
      </span>
    )
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed} aria-label={label} className={`pressable ${look}`}>
      {icon}
    </button>
  )
}

/** "+" of a food row: adds the food to the plate, "✓" takes it off again. */
function PlateToggle({ picked, name, onClick }: { picked: boolean; name: string; onClick(): void }) {
  return (
    <PlateMark
      picked={picked}
      pressed={picked}
      onClick={onClick}
      label={picked ? t('{name} is on the plate – tap to remove', { name }) : t('Add {name} to plate', { name })}
    />
  )
}

function FoodRow({
  food: f,
  picked = false,
  onPick,
  onOpen,
  badge,
  amount: chosen,
  multi = false,
}: {
  food: FoodItem
  picked?: boolean
  /** Multi-select (ingredient picker): the whole row toggles "+" / "✓". */
  multi?: boolean
  onPick(): void
  onOpen?(): void
  badge?: string
  /** Amount to show (and add) instead of the food's default, e.g. the usual amount at this hour. */
  amount?: { qty: number; portion: Portion }
}) {
  const { amount, portion } = chosen ? { amount: chosen.qty, portion: chosen.portion } : defaultAmount(f)
  const n = nutrientsForGrams(f.per100g!, amount * portion.grams)
  const amountText = formatEntryAmount({ servingSize: portion.label, servingQty: amount, servingWeightG: portion.grams })
  const text = (
    <div className="min-w-0 flex-1">
      <div className="truncate text-body">
        {f.name}
        {f.source === 'recipe' && <span className="ml-1 text-micro text-muted">{t('Recipe')}</span>}
        {badge && <span className="ml-1 text-micro text-muted">{badge}</span>}
      </div>
      <div className="truncate text-label text-muted">
        {f.brand ? `${f.brand} · ` : ''}
        {amountText} · <MacroLine values={n} />
        {f.logCount > 0 && ` · ${f.logCount}×`}
      </div>
    </div>
  )
  // With details: row → detail page, "+" → onto the plate. Without (ingredient picker): the whole row adds.
  if (!onOpen)
    return (
      <li>
        <button
          onClick={onPick}
          aria-pressed={multi ? picked : undefined}
          className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 py-1.5 text-left active:bg-surface-2"
        >
          {text}
          <PlateMark picked={multi && picked} />
        </button>
      </li>
    )
  return (
    <li className="flex min-h-14 items-center gap-1 rounded-control active:bg-surface-2">
      <button onClick={onOpen} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2 py-1.5 text-left">
        {text}
      </button>
      <PlateToggle picked={picked} name={f.name} onClick={onPick} />
    </li>
  )
}

/**
 * The logger's search state: a search field with a scan button, one row of filter chips, then the list — usual foods
 * for this hour, saved meals, the local catalog (most-logged first) and an explicit Open Food Facts search. Picked
 * online products are cached into the local catalog (IndexedDB).
 */
export function CatalogSearch({
  onPick,
  onUnpick,
  onOpen,
  onOpenMeal,
  onAddMeal,
  suggestions = [],
  onPickSuggestion,
  fits = [],
  hour,
  yesterday,
  inPlate,
  onCreateFood,
  onCreateRecipe,
  onScan,
  onQuick,
  filter = 'all',
  onFilter,
  autoFocus = true,
  multi = false,
  initialQuery = '',
  onDescribe,
  onWhatFits,
}: {
  onPick(food: FoodItem): void
  /** Takes every plate line of this food off again ("✓" → "+"). */
  onUnpick?(food: FoodItem): void
  /** Optional: saved meals are listed above the foods (tap → meal page, "+" → onto the plate). */
  onOpenMeal?(meal: SavedMeal): void
  onAddMeal?(meal: SavedMeal): void
  /** Shown while the search is empty: foods usually eaten at this hour, and "same as yesterday". */
  suggestions?: Suggestion[]
  /** Foods from the own catalog that fit what is left on the shown day (lib/fits); shown while the search is empty. */
  fits?: Fit[]
  onPickSuggestion?(s: { food: FoodItem; qty: number; portion: Portion }): void
  yesterday?: { count: number; kcal: number; onCopy(): void }
  /** Hour being logged: meals usually eaten then come first. */
  hour?: number | null
  /** Optional: tapping a row opens the food's detail page ("+" still adds directly). */
  onOpen?(food: FoodItem): void
  inPlate?: Set<string>
  /** "New food", and "Create … as a food" with the search text as its name. */
  onCreateFood?(name?: string): void
  onCreateRecipe?(): void
  /** Scan button inside the search field. */
  onScan?(): void
  /** "Quick entry" chip at the end of the filter row (opens a page, is never shown as selected). */
  onQuick?(): void
  /** Search text to start with (a line of "Check the suggestion" being replaced). */
  initialQuery?: string
  /** AI "Describe" (F1): button in the search field and the row for texts with several foods; only while AI is available. */
  onDescribe?(text: string): void
  /** AI "What fits?" (F3): last chip of the row; only while AI is available and there are targets. */
  onWhatFits?(): void
  filter?: CatalogFilter
  /** Without it there is no chip row (e.g. the ingredient picker). */
  onFilter?(filter: CatalogFilter): void
  autoFocus?: boolean
  /** Several foods are picked at once (ingredients): tapping toggles, the caller takes them over. */
  multi?: boolean
}) {
  const foods = useStore((s) => s.foods)
  const meals = useStore((s) => s.meals)
  const [query, setQuery] = useState(initialQuery)
  const input = useRef<HTMLInputElement>(null)
  const q = useDeferredValue(query)
  const showMeals = !!onOpenMeal && (filter === 'all' || filter === 'meals')
  const mealHits = useMemo(
    () => (showMeals ? searchMeals(meals, q, hour ?? undefined).slice(0, filter === 'meals' ? 60 : q.trim() ? 20 : 5) : []),
    [meals, q, showMeals, filter, hour],
  )
  const pool = useMemo(
    () =>
      filter === 'meals'
        ? []
        : filter === 'favorites'
          ? foods.filter((f) => f.favorite)
          : filter === 'recipes'
            ? foods.filter((f) => f.source === 'recipe')
            : foods,
    [foods, filter],
  )
  const results = useMemo(() => searchFoods(pool, q, 60), [pool, q])
  const [online, setOnline] = useState<
    | { query: string; state: 'loading'; retrying?: boolean }
    | { query: string; state: 'done'; result: Exclude<OffSearch, { status: 'aborted' }>; page: number; loadingMore?: boolean; moreError?: string }
    | null
  >(null)
  /** The running Open Food Facts request: a new query, a new search or closing the logger cancels it. */
  const request = useRef<AbortController | null>(null)
  const startRequest = () => {
    request.current?.abort()
    request.current = new AbortController()
    return request.current.signal
  }
  useEffect(() => () => request.current?.abort(), [])
  const localCount = foods.filter((f) => !f.isQuickAdd).length
  const term = query.trim()
  const canSearchOnline = filter === 'all' && term.length >= 2
  const isOnline = useOnline()
  const usual = !term && filter === 'all'
  const showYesterday = usual && !!yesterday && yesterday.count > 0
  const shownSuggestions = usual ? suggestions : []
  // Only while the search is empty, and never a food the hour's suggestions already offer above.
  const shownFits = usual ? fits.filter((f) => !shownSuggestions.some((sg) => sg.food.id === f.food.id)) : []
  const time = hourToTime(hour ?? 12)

  // A new query invalidates old online results and cancels a running request (the user re-triggers explicitly —
  // OFF rate limits searches).
  useEffect(() => {
    if (online && online.query !== query.trim()) {
      request.current?.abort()
      setOnline(null)
    }
  }, [query, online])

  /** Only for the "All" filter, which is the only one showing online results. */
  async function searchOnline() {
    if (!canSearchOnline || (online?.state === 'loading' && online.query === term) || !isOnline) return
    const signal = startRequest()
    setOnline({ query: term, state: 'loading' })
    const result = await searchOffProducts(term, todayISO(), {
      signal,
      onRetry: () => setOnline((cur) => (cur?.state === 'loading' && cur.query === term ? { ...cur, retrying: true } : cur)),
    })
    if (result.status === 'aborted') return
    // Only the answer for the text still searched for is shown.
    setOnline((cur) => (cur?.state === 'loading' && cur.query === term ? { query: term, state: 'done', result, page: 1 } : cur))
  }

  // "Search online automatically" (R27, device-local, off by default): no local hit for 600 ms → one request per text.
  const autoOnline = useStore((s) => !!s.settings.autoOnlineSearch)
  const autoTried = useRef(new Set<string>())
  // biome-ignore lint/correctness/useExhaustiveDependencies: searchOnline reads the current query; the timer restarts on every keystroke
  useEffect(() => {
    if (!autoOnline || !isOnline || filter !== 'all' || term.length < 3 || results.length > 0 || online) return
    if (autoTried.current.has(term)) return
    const timer = setTimeout(() => {
      autoTried.current.add(term)
      void searchOnline()
    }, 600)
    return () => clearTimeout(timer)
  }, [autoOnline, isOnline, filter, term, results.length, online])

  /** Next page of online results, appended (OFF rate limit: only on tap). */
  async function loadMore() {
    if (online?.state !== 'done' || online.result.status !== 'ok' || online.loadingMore) return
    const prev = online
    const ok = prev.result as Extract<OffSearch, { status: 'ok' }>
    setOnline({ ...prev, loadingMore: true, moreError: undefined })
    const next = await searchOffProducts(prev.query, todayISO(), { page: prev.page + 1, signal: startRequest() })
    if (next.status === 'aborted') return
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

  /** "+" adds, "✓" takes the food off again; after adding, the search text is selected so typing replaces it ([E-07]). */
  const toggle = (food: FoodItem, add: () => void) => {
    if (multi) return add()
    if (onUnpick && inPlate?.has(food.id)) return onUnpick(food)
    add()
    if (input.current?.value) input.current.select()
  }

  const knownBarcodes = new Set(results.map((f) => f.barcode).filter(Boolean))
  const foodsHere = term
    ? results
    : results.filter((f) => !shownSuggestions.some((sg) => sg.food.id === f.id) && !shownFits.some((fit) => fit.food.id === f.id))
  const emptyText =
    filter === 'favorites'
      ? t('No favorites yet – tap the heart on a food.')
      : filter === 'recipes'
        ? t('No recipes yet.')
        : filter === 'meals'
          ? t('No saved meals yet.')
          : localCount
            ? t('Nothing found.')
            : t('Your catalog is still empty. Type a name and search Open Food Facts online, scan a barcode or create a custom food.')
  // A text with a comma or an amount with a unit ("2 eggs, toast", "150 g skyr") and nothing in the catalog: offer F1.
  const severalFoods = filter === 'all' && !results.length && (term.includes(',') || /\d\s*[a-zäöüß]+/i.test(term))
  const nothingHere = !foodsHere.length && !mealHits.length && !shownSuggestions.length && !shownFits.length && !showYesterday && !canSearchOnline

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 bg-surface px-4 pb-1 pt-2">
        <form
          className="relative"
          onSubmit={(e) => {
            e.preventDefault()
            void searchOnline()
          }}
        >
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width={20} height={20} />
          <input
            ref={input}
            className={`field !pl-10 ${onScan && onDescribe ? '!pr-24' : onScan || onDescribe ? '!pr-14' : ''}`}
            type="search"
            enterKeyHint="search"
            aria-label={t('Search foods')}
            placeholder={localCount ? tn(localCount, 'Search {n} food…', 'Search {n} foods…') : t('Search foods…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus={autoFocus}
          />
          {onScan && (
            <button
              type="button"
              onClick={onScan}
              aria-label={t('Scan barcode')}
              className="pressable absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-control"
            >
              <IconBarcode width={20} height={20} />
            </button>
          )}
          {onDescribe && (
            <button
              type="button"
              onClick={() => onDescribe(term)}
              aria-label={t('Describe what you ate')}
              className={`pressable absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-control ${onScan ? 'right-11' : 'right-0.5'}`}
            >
              <IconDescribe width={20} height={20} />
            </button>
          )}
        </form>
        {onFilter && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1.5">
            <div role="radiogroup" aria-label={t('Show')} className="flex gap-2">
              {FILTERS.map(({ id, label }) => (
                <Chip key={id} radio selected={filter === id} onClick={() => onFilter(id)}>
                  {t(label)}
                </Chip>
              ))}
            </div>
            {onQuick && (
              <Chip onClick={onQuick}>
                <IconBolt width={16} height={16} aria-hidden />
                {t('Quick entry')}
              </Chip>
            )}
            {onWhatFits && <Chip onClick={onWhatFits}>{t('What fits?')}</Chip>}
          </div>
        )}
      </div>

      {(showYesterday || shownSuggestions.length > 0) && (
        <>
          <h3 className={HEADING}>{t('Usually at {time}', { time })}</h3>
          <ul className="px-2">
            {showYesterday && (
              <li>
                <button
                  onClick={yesterday!.onCopy}
                  className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 py-1.5 text-left active:bg-surface-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-body">{t('Same as yesterday at {time}', { time })}</div>
                    <div className="truncate text-label tabular-nums text-muted">
                      {tn(yesterday!.count, '{n} entry', '{n} entries')} · {fmtE(yesterday!.kcal)} {eu()}
                    </div>
                  </div>
                  <PlateMark />
                </button>
              </li>
            )}
            {shownSuggestions.map((sg) => (
              <FoodRow
                key={sg.food.id}
                food={sg.food}
                amount={sg}
                picked={inPlate?.has(sg.food.id)}
                onPick={() => toggle(sg.food, () => (onPickSuggestion ? onPickSuggestion(sg) : onPick(sg.food)))}
                onOpen={onOpen && (() => onOpen(sg.food))}
              />
            ))}
          </ul>
        </>
      )}

      {shownFits.length > 0 && (
        <>
          <h3 className={HEADING}>{t('Fits what is left')}</h3>
          <ul className="px-2">
            {shownFits.map((f) => (
              <FoodRow
                key={f.food.id}
                food={f.food}
                amount={f}
                picked={inPlate?.has(f.food.id)}
                onPick={() => toggle(f.food, () => (onPickSuggestion ? onPickSuggestion(f) : onPick(f.food)))}
                onOpen={onOpen && (() => onOpen(f.food))}
              />
            ))}
          </ul>
        </>
      )}

      {mealHits.length > 0 && (
        <>
          <h3 className={HEADING}>{t('Meals')}</h3>
          <ul className="px-2">
            {mealHits.map((m) => {
              const mt = mealTotals(m, foods)
              return (
                <li key={m.id} className="flex min-h-14 items-center gap-1 rounded-control active:bg-surface-2">
                  <button onClick={() => onOpenMeal?.(m)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2 py-1.5 text-left">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-body">
                        {m.name}
                        {m.favorite && <IconStar width={16} height={16} className="mb-0.5 ml-1 inline text-muted" />}
                      </div>
                      <div className="truncate text-label text-muted">
                        {tn(m.items.length, '{n} food', '{n} foods')} · <MacroLine values={mt} />
                      </div>
                    </div>
                  </button>
                  {onAddMeal && <PlateMark onClick={() => onAddMeal(m)} label={t('Add meal {name} to plate', { name: m.name })} />}
                </li>
              )
            })}
          </ul>
        </>
      )}

      {foodsHere.length > 0 && (
        <>
          <h3 className={HEADING}>{term ? t('Your catalog · {n}', { n: results.length }) : t('Recent and frequent')}</h3>
          <ul className="px-2">
            {foodsHere.map((f) => (
              <FoodRow
                key={f.id}
                food={f}
                multi={multi}
                picked={inPlate?.has(f.id)}
                onPick={() => toggle(f, () => onPick(f))}
                onOpen={onOpen && (() => onOpen(f))}
              />
            ))}
          </ul>
        </>
      )}
      {nothingHere &&
        (filter === 'meals' && !term ? (
          <div className="px-4">
            <EmptyState title={t('A meal is several foods you log together.')} text={t('Save a plate as a meal to see it here.')} />
          </div>
        ) : filter === 'recipes' && !term ? (
          <div className="px-4">
            <EmptyState
              title={t('A recipe is one dish made of ingredients, logged per serving.')}
              action={onCreateRecipe ? { label: t('New recipe'), onClick: onCreateRecipe } : undefined}
            />
          </div>
        ) : (
          <p className="px-6 py-3 text-center text-label text-muted">{emptyText}</p>
        ))}

      {term && !results.length && filter === 'all' && onCreateFood && (
        <div className="px-4 pt-3">
          <button className="btn w-full" onClick={() => onCreateFood(term)}>
            <IconPlus width={20} height={20} />
            {t('Create “{q}” as a food', { q: term })}
          </button>
        </div>
      )}

      {onDescribe && severalFoods && (
        <div className="px-4 pt-3">
          <button className="btn w-full" onClick={() => onDescribe(term)}>
            <IconDescribe width={20} height={20} aria-hidden />
            <span className="min-w-0 truncate">{t('Add “{q}” as several foods', { q: term })}</span>
          </button>
        </div>
      )}

      {canSearchOnline && (
        <div className="px-2 pb-2">
          <h3 className="px-2 pb-1 pt-3 text-micro uppercase tracking-wide text-muted">{t('Online · Open Food Facts')}</h3>
          {online?.state === 'done' && online.result.status === 'ok' ? (
            online.result.foods.length ? (
              <ul>
                {online.result.foods.map((f) => {
                  const known = f.barcode ? findByBarcode(foods, f.barcode) : undefined
                  const picked = !!inPlate?.has(f.id) || (!!known && !!inPlate?.has(known.id))
                  return (
                    <FoodRow
                      key={f.id}
                      food={f}
                      badge={knownBarcodes.has(f.barcode) ? t('in catalog') : undefined}
                      picked={picked}
                      // Online products are cached into the catalog first (saveFood merges by barcode, keeping id & usage).
                      onPick={() => toggle(known ?? f, () => onPick(cacheOnlineFood(f)))}
                      onOpen={onOpen && (() => onOpen(cacheOnlineFood(f)))}
                    />
                  )
                })}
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
            <LoadingRows busy={online.retrying} />
          ) : online?.state === 'done' && online.result.status === 'error' && isOnline ? (
            <OnlineError onRetry={() => void searchOnline()} />
          ) : (
            <button className="btn mt-1 w-full" onClick={() => void searchOnline()} disabled={!isOnline}>
              {isOnline && <IconSearch width={16} height={16} />}
              {isOnline ? t('Search “{q}” online', { q: term }) : t('Offline – your catalog only')}
            </button>
          )}
        </div>
      )}

      {(onCreateFood || onCreateRecipe) && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-4 pt-4">
          {onCreateFood && (
            <button className="btn" onClick={() => onCreateFood()}>
              <IconPlus width={20} height={20} />
              {t('New food')}
            </button>
          )}
          {onCreateRecipe && (
            <button className="btn" onClick={onCreateRecipe}>
              <IconPlus width={20} height={20} />
              {t('New recipe')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Three grey placeholder rows while the online search loads ([X-02]); the status text is for screen readers, and
 * visible while Open Food Facts is busy and a retry waits (`busy`).
 */
function LoadingRows({ busy = false }: { busy?: boolean }) {
  return (
    <div className="space-y-2 px-2 py-2">
      <p role="status" className={busy ? 'px-2 text-label text-muted' : 'sr-only'}>
        {busy ? t('Open Food Facts is busy – trying again …') : t('Searching …')}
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
