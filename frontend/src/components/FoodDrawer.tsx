import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayISO } from '../lib/dates'
import { defaultAmount, entryFromFood, foodAtGrams, hourToTime, quickAddEntry, sumNutrients } from '../lib/foodLog'
import { mealFromParts, mealToParts } from '../lib/meals'
import { sameHourYesterday, suggestFoods } from '../lib/suggestions'
import { fmtE, formatDayLabel, parseNum } from '../lib/format'
import { fetchOffProduct, findByBarcode } from '../lib/openFoodFacts'
import type { FoodItem, SavedMeal } from '../lib/types'
import { useDayTotals, useDayTargets } from '../store/selectors'
import { newId, useStore } from '../store/useStore'
import { undoable } from '../store/undo'
import { useUI, type PlateItem } from '../store/useUI'
import { BarcodeScanner } from './BarcodeScanner'
import { CatalogSearch } from './drawer/CatalogSearch'
import { foodActions } from './drawer/foodActions'
import { FoodDetail } from './drawer/FoodDetail'
import { MealDetail } from './drawer/MealDetail'
import { CustomFoodEditor } from './drawer/FoodEditor'
import { Plate } from './drawer/Plate'
import { addToPlate } from './drawer/plateActions'
import { QuickAdd } from './drawer/QuickAdd'
import { RecipeBuilder } from './drawer/RecipeBuilder'
import { IconBarcode, IconBolt, IconSearch } from './icons'
import { Sheet } from './Sheet'
import { t, tn, type TKey } from '../i18n'

type Tab = 'scan' | 'quick' | 'search'
type ScanState =
  | { state: 'scanning' }
  | { state: 'looking'; code: string }
  | { state: 'found'; food: FoodItem; from: 'catalog' | 'off' }
  | { state: 'not_found'; code: string }
  | { state: 'error'; code: string; error: string }

const TABS: { id: Tab; label: TKey; Icon: typeof IconBarcode }[] = [
  { id: 'scan', label: 'Scan', Icon: IconBarcode },
  { id: 'quick', label: 'Quick Add', Icon: IconBolt },
  { id: 'search', label: 'Search', Icon: IconSearch },
]

/**
 * Food logger. Its pages (food detail, editors, ingredient picker) and the plate live in the UI store,
 * so the back button steps back page by page and closing the drawer never loses the plate.
 */
export function FoodDrawer() {
  const hour = useUI((s) => s.drawerHour)
  const date = useUI((s) => s.selectedDate)
  const drawerTab = useUI((s) => s.drawerTab)
  const editor = useUI((s) => s.drawerEditor)
  const plate = useUI((s) => s.plate)
  const detailId = useUI((s) => s.drawerDetailId)
  const detailInitial = useUI((s) => s.drawerDetailInitial)
  // Looked up live, so favorites/edits show at once and a deleted food closes its page.
  const detail = useStore((s) => (detailId ? s.foods.find((f) => f.id === detailId) : undefined)) ?? null
  const mealId = useUI((s) => s.drawerMealId)
  const meal = useStore((s) => (mealId ? s.meals.find((m) => m.id === mealId) : undefined)) ?? null
  const editing = useStore((s) => (editor?.foodId ? s.foods.find((f) => f.id === editor.foodId) : undefined))
  const { closeDrawer, set: setUI, showToast } = useUI.getState()
  const { addFoodLogs, saveFood, saveMeal, markMealLogged } = useStore.getState()

  const [tab, setTab] = useState<Tab>('search')
  const [recipesOnly, setRecipesOnly] = useState(false)
  const [scan, setScan] = useState<ScanState>({ state: 'scanning' })
  const [scanKey, setScanKey] = useState(0)
  const dayTotals = useDayTotals(date)
  const plateTotals = useMemo(() => sumNutrients(plate.map((i) => foodAtGrams(i.food, (parseNum(i.amount) ?? 0) * i.portion.grams).core)), [plate])
  const foodLogs = useStore((s) => s.foodLogs)
  const foods = useStore((s) => s.foods)
  const onPlate = useMemo(() => new Set(plate.map((p) => p.food.id)), [plate])
  const suggestions = useMemo(
    () => (hour == null ? [] : suggestFoods(foodLogs, foods, hour, date, { exclude: onPlate })),
    [foodLogs, foods, hour, date, onPlate],
  )
  const yesterdayEntries = useMemo(() => (hour == null ? [] : sameHourYesterday(foodLogs, date, hour)), [foodLogs, date, hour])
  const targets = useDayTargets(date)

  const open = hour != null
  const wasOpen = useRef(open)
  useEffect(() => {
    if (open) {
      // Entry point chosen with "+", its long-press quick actions or an app shortcut.
      setRecipesOnly(drawerTab === 'recipes')
      setTab(drawerTab === 'scan' ? 'scan' : drawerTab === 'quick' ? 'quick' : 'search')
    } else {
      setScan({ state: 'scanning' })
      const items = useUI.getState().plate.length
      // Don't push away an "Undo" that the closing action just offered.
      if (wasOpen.current && items && !useUI.getState().toast?.action) showToast(t('Plate kept · {items}', { items: tn(items, '{n} food', '{n} foods') }))
    }
    wasOpen.current = open
  }, [open, drawerTab, showToast])

  const setPlate = (items: PlateItem[]) => setUI({ plate: items })
  const openFood = (f: FoodItem) => setUI({ drawerDetailId: f.id })
  const backToSearch = () => setUI({ drawerDetailId: null })

  const onBarcode = useCallback(
    async (code: string) => {
      const local = findByBarcode(useStore.getState().foods, code)
      if (local) {
        addToPlate(local)
        return setScan({ state: 'found', food: local, from: 'catalog' })
      }
      setScan({ state: 'looking', code })
      const r = await fetchOffProduct(code, todayISO())
      if (r.status === 'found') {
        saveFood(r.food, { refresh: true }) // cache in IndexedDB for offline re-scans (keeps your units & corrections)
        const cached = findByBarcode(useStore.getState().foods, code) ?? r.food
        addToPlate(cached)
        setScan({ state: 'found', food: cached, from: 'off' })
      } else if (r.status === 'not_found') setScan({ state: 'not_found', code })
      else setScan({ state: 'error', code, error: r.error })
    },
    [saveFood],
  )

  if (!open) return null
  const time = hourToTime(hour)

  /** Logs the plate (plus an item chosen on a food page) at the selected hour and empties it; "Undo" removes the entries again. */
  const logPlate = (extra: PlateItem[] = [], alsoUndoable?: () => void) => {
    const entries = [...plate, ...extra].map((i) => entryFromFood(i.food, parseNum(i.amount)!, date, time, newId(), i.portion))
    undoable(t('{items} at {time}', { items: tn(entries.length, '{n} entry', '{n} entries'), time }), () => {
      alsoUndoable?.()
      addFoodLogs(entries)
    })
    setUI({ plate: [] })
    closeDrawer()
  }

  /** New food / recipe: save it and put it on the plate. */
  const saveNew = (food: FoodItem) => {
    saveFood(food)
    addToPlate(food)
    setUI({ drawerEditor: null })
    setTab('search')
  }

  /** Edited food / recipe: save it and return to its page. */
  const saveEdited = (food: FoodItem) => {
    saveFood(food)
    setUI({ drawerEditor: null, drawerDetailId: food.id })
    showToast(t('Saved'))
  }

  /** All foods of a saved meal onto the plate (deleted foods are reported). */
  const addMeal = (m: SavedMeal) => {
    const { parts, missing } = mealToParts(m, useStore.getState().foods)
    for (const p of parts) addToPlate(p.food, { amount: p.qty, portion: p.portion })
    markMealLogged(m.id, date, hour ?? undefined)
    setUI({ drawerMealId: null })
    showToast(`${t('{name} added to plate', { name: m.name })}${missing.length ? ` (${t('{n} no longer in your foods', { n: missing.length })})` : ''}`)
  }

  const logMeal = (m: SavedMeal) => {
    const { parts } = mealToParts(m, useStore.getState().foods)
    logPlate(
      parts.map((p) => ({ key: newId(), food: p.food, amount: String(p.qty), portion: p.portion })),
      () => markMealLogged(m.id, date, hour ?? undefined),
    )
  }

  const savePlateAsMeal = (name: string) => {
    const parts = plate.map((i) => ({ food: i.food, qty: parseNum(i.amount) ?? 0, portion: i.portion }))
    saveMeal(mealFromParts(newId(), name, parts))
    showToast(t('Meal “{name}” saved', { name }))
  }

  const closeEditor = () => setUI({ drawerEditor: null, drawerPicking: false, drawerDetailId: editor?.foodId ?? null })

  const rescan = () => {
    setScan({ state: 'scanning' })
    setScanKey((k) => k + 1)
  }

  const page = detail ? 'detail' : meal ? 'meal' : editor?.kind === 'recipe' ? 'recipe' : 'tabs'

  return (
    <Sheet
      open
      onClose={closeDrawer}
      title={
        <div className="flex items-center gap-2">
          <span className="font-semibold">{t('Log')}</span>
          <span className="whitespace-nowrap text-label text-muted">{formatDayLabel(date, todayISO())} ·</span>
          <select
            className="rounded-control border border-line bg-surface-2 px-2 py-1 text-body tabular-nums"
            value={hour}
            onChange={(e) => setUI({ drawerHour: Number(e.target.value) })}
            aria-label={t('Time')}
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {hourToTime(h)}
              </option>
            ))}
          </select>
          {targets && (
            <span className="ml-auto rounded-full border-2 border-kcal px-2.5 py-0.5 text-label font-semibold tabular-nums" title={t('Eaten today / target')}>
              {fmtE(dayTotals.calories)} / {fmtE(targets.kcal)}
            </span>
          )}
        </div>
      }
      footer={page === 'tabs' ? <Plate items={plate} onChange={setPlate} onLog={() => logPlate()} onSaveMeal={savePlateAsMeal} /> : undefined}
    >
      {page === 'detail' && detail && (
        <FoodDetail
          key={detail.id}
          food={detail}
          initial={detailInitial?.foodId === detail.id ? detailInitial : defaultAmount(detail)}
          actions={foodActions(detail)}
          onBack={backToSearch}
          onAdd={(amount, portion) => {
            addToPlate(detail, { amount, portion })
            backToSearch()
            showToast(t('{name} added to plate', { name: detail.name }))
          }}
          onLog={(amount, portion) => logPlate([{ key: newId(), food: detail, amount: String(amount), portion }])}
          plate={{ count: plate.length, totals: plateTotals }}
        />
      )}

      {page === 'meal' && meal && (
        <MealDetail key={meal.id} meal={meal} onBack={() => setUI({ drawerMealId: null })} onAdd={() => addMeal(meal)} onLog={() => logMeal(meal)} />
      )}

      {page === 'recipe' && <RecipeBuilder key={editing?.id ?? 'new'} initial={editing} onSave={editing ? saveEdited : saveNew} onCancel={closeEditor} />}

      {page === 'tabs' && (
        <>
          <div className="sticky top-0 z-20 grid grid-cols-3 gap-1 border-b border-line bg-surface p-2" role="tablist">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id && !editor}
                onClick={() => {
                  setTab(id)
                  setUI({ drawerEditor: null })
                  setRecipesOnly(false)
                }}
                className={`flex items-center justify-center gap-1.5 rounded-control py-2 text-body ${tab === id && !editor ? 'bg-surface-2 text-text' : 'text-muted'}`}
              >
                <Icon width={20} height={20} />
                {t(label)}
              </button>
            ))}
          </div>

          {editor?.kind === 'food' && (
            <CustomFoodEditor
              key={editing?.id ?? 'new'}
              barcode={editor.barcode}
              initial={editing}
              onSave={editing ? saveEdited : saveNew}
              onCancel={closeEditor}
            />
          )}

          {!editor && tab === 'scan' && (
            <div className="space-y-3 p-4">
              {scan.state === 'scanning' ? (
                <BarcodeScanner key={scanKey} onDetected={(c) => void onBarcode(c)} />
              ) : (
                <div className="space-y-3 rounded-card border border-line p-4">
                  {scan.state === 'looking' && <p className="text-label text-muted">{t('Looking up {code} on Open Food Facts…', { code: scan.code })}</p>}
                  {scan.state === 'found' && (
                    <p className="text-body">
                      <span className="font-medium">{scan.food.name}</span>
                      {scan.food.brand ? ` · ${scan.food.brand}` : ''} {t('is on your plate')}
                      <span className="block text-label text-muted">
                        {scan.from === 'catalog' ? t('From your catalog') : t('From Open Food Facts – saved locally')}
                      </span>
                      <button
                        className="mt-2 text-body underline underline-offset-4"
                        onClick={() => {
                          // Show the scanned product's page; it is already on the plate, so take it off again.
                          const items = useUI.getState().plate
                          const last = items.map((x) => x.food.id).lastIndexOf(scan.food.id)
                          setPlate(items.filter((_, i) => i !== last))
                          openFood(scan.food)
                        }}
                      >
                        {t('Details & adjust amount')}
                      </button>
                    </p>
                  )}
                  {scan.state === 'not_found' && (
                    <>
                      <p className="text-body">{t('Barcode {code} is unknown.', { code: scan.code })}</p>
                      <button className="btn w-full" onClick={() => setUI({ drawerEditor: { kind: 'food', barcode: scan.code } })}>
                        {t('Create as custom food')}
                      </button>
                    </>
                  )}
                  {scan.state === 'error' && (
                    <p className="text-body">{t('Lookup failed ({error}). Offline? Create the food manually.', { error: scan.error })}</p>
                  )}
                  {scan.state !== 'looking' && (
                    <button className="btn btn-primary w-full" onClick={rescan}>
                      {t('Scan next barcode')}
                    </button>
                  )}
                </div>
              )}
              <p className="text-label text-muted">{t('Your local catalog first, then Open Food Facts (directly from the browser).')}</p>
            </div>
          )}

          {!editor && tab === 'quick' && (
            <QuickAdd
              onSubmit={(v) => {
                undoable(t('{n} {unit} at {time}', { n: fmtE(v.calories), time }), () => addFoodLogs([quickAddEntry(v, date, time, newId())]))
                closeDrawer()
              }}
            />
          )}

          {!editor && tab === 'search' && (
            <CatalogSearch
              onPick={(f) => addToPlate(f)}
              onOpen={openFood}
              onOpenMeal={(m) => setUI({ drawerMealId: m.id })}
              onAddMeal={addMeal}
              suggestions={suggestions}
              hour={hour}
              suggestLabel={t('Suggested for {time}', { time })}
              onPickSuggestion={(sg) => addToPlate(sg.food, { amount: sg.qty, portion: sg.portion })}
              yesterday={{
                label: t('Same as yesterday at {time}', { time }),
                count: yesterdayEntries.length,
                kcal: yesterdayEntries.reduce((a, e) => a + (e.calories ?? 0), 0),
                onCopy: () => {
                  undoable(t('Copied {items} from yesterday', { items: tn(yesterdayEntries.length, '{n} entry', '{n} entries') }), () =>
                    useStore.getState().copyFoodLogs(
                      yesterdayEntries.map((e) => e.id),
                      date,
                      time,
                    ),
                  )
                  closeDrawer()
                },
              }}
              inPlate={onPlate}
              onCreateFood={() => setUI({ drawerEditor: { kind: 'food' } })}
              onCreateRecipe={() => setUI({ drawerEditor: { kind: 'recipe' } })}
              recipesOnly={recipesOnly}
              autoFocus={false}
            />
          )}
        </>
      )}
    </Sheet>
  )
}
