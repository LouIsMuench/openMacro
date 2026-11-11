import { useCallback, useEffect, useMemo, useState } from 'react'
import { todayISO } from '../lib/dates'
import { defaultAmount, hourToTime, quickAddEntry } from '../lib/foodLog'
import { defaultMealName, mealFromParts, mealToParts } from '../lib/meals'
import { sameHourYesterday, suggestFoods } from '../lib/suggestions'
import { fmtE, parseNum } from '../lib/format'
import { fetchOffProduct, findByBarcode } from '../lib/openFoodFacts'
import type { FoodItem, SavedMeal } from '../lib/types'
import { newId, useStore } from '../store/useStore'
import { undoableLog } from '../store/undo'
import { useUI, type PlateItem } from '../store/useUI'
import { BarcodeScanner } from './BarcodeScanner'
import { CatalogSearch, type CatalogFilter } from './drawer/CatalogSearch'
import { foodActions, toggleFavorite } from './drawer/foodActions'
import { FoodDetail } from './drawer/FoodDetail'
import { MealDetail } from './drawer/MealDetail'
import { CustomFoodEditor } from './drawer/FoodEditor'
import { PlateFooter, PlateLogButton, PlatePage } from './drawer/Plate'
import { addQuickToPlate, addToPlate, plateEntry, plateNutrients } from './drawer/plateActions'
import { QuickAdd } from './drawer/QuickAdd'
import { RecipeBuilder } from './drawer/RecipeBuilder'
import { TimeChip } from './drawer/TimeChip'
import { useBackLayer } from './useBackLayer'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n'

/** Pages of the logger below the food/meal pages: the search (start), and the scan and quick-entry sub-pages. */
type Mode = 'search' | 'scan' | 'quick'
type ScanState =
  | { state: 'scanning' }
  | { state: 'looking'; code: string }
  | { state: 'found'; food: FoodItem; from: 'catalog' | 'off' }
  | { state: 'not_found'; code: string }
  | { state: 'error'; code: string; error: string }

/** Title of a logger sub-page (its "‹" sits in the sheet header, where the "✕" is on the search page). */
function SubHeader({ title }: { title: string }) {
  return <h3 className="truncate px-4 pt-1 text-section font-semibold">{title}</h3>
}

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
  const plateOpen = useUI((s) => s.drawerPlateOpen)
  const plateEditKey = useUI((s) => s.drawerPlateEdit)
  const plateEdit = plateEditKey ? plate.find((i) => i.key === plateEditKey) : undefined
  const detailId = useUI((s) => s.drawerDetailId)
  const detailInitial = useUI((s) => s.drawerDetailInitial)
  // Looked up live, so favorites/edits show at once and a deleted food closes its page.
  const detail = useStore((s) => (detailId ? s.foods.find((f) => f.id === detailId) : undefined)) ?? null
  const mealId = useUI((s) => s.drawerMealId)
  const meal = useStore((s) => (mealId ? s.meals.find((m) => m.id === mealId) : undefined)) ?? null
  const editing = useStore((s) => (editor?.foodId ? s.foods.find((f) => f.id === editor.foodId) : undefined))
  const { closeDrawer, set: setUI, showToast } = useUI.getState()
  const { addFoodLogs, saveFood, saveMeal, markMealLogged } = useStore.getState()

  const [mode, setMode] = useState<Mode>('search')
  const [filter, setFilter] = useState<CatalogFilter>('all')
  const [scan, setScan] = useState<ScanState>({ state: 'scanning' })
  const [scanKey, setScanKey] = useState(0)
  const plateTotals = useMemo(() => plateNutrients(plate), [plate])
  const foodLogs = useStore((s) => s.foodLogs)
  const foods = useStore((s) => s.foods)
  const onPlate = useMemo(() => new Set(plate.flatMap((p) => (p.food ? [p.food.id] : []))), [plate])
  const suggestions = useMemo(
    () => (hour == null ? [] : suggestFoods(foodLogs, foods, hour, date, { exclude: onPlate })),
    [foodLogs, foods, hour, date, onPlate],
  )
  const yesterdayEntries = useMemo(() => (hour == null ? [] : sameHourYesterday(foodLogs, date, hour)), [foodLogs, date, hour])

  const open = hour != null
  useEffect(() => {
    if (open) {
      // Entry point chosen with "+", its long-press quick actions or an app shortcut.
      setFilter(drawerTab === 'recipes' ? 'recipes' : 'all')
      setMode(drawerTab === 'scan' ? 'scan' : drawerTab === 'quick' ? 'quick' : 'search')
    } else setScan({ state: 'scanning' })
    // A kept plate shows as a count on "+" in the dock ([T-06]), so closing needs no message.
  }, [open, drawerTab])

  const setPlate = (items: PlateItem[]) => setUI({ plate: items })
  // Scan and quick entry are pages on top of the search: back returns to it.
  useBackLayer(open && mode !== 'search' && !detailId && !mealId && !editor && !plateOpen && !plateEditKey, () => setMode('search'))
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

  /** Logs these lines at the selected hour and closes the logger; "Undo" removes the entries again. */
  const logItems = (items: PlateItem[], { clearPlate = false, alsoUndoable }: { clearPlate?: boolean; alsoUndoable?: () => void } = {}) => {
    const entries = items.map((i) => plateEntry(i, date, time))
    undoableLog(t('{items} at {time}', { items: tn(entries.length, '{n} entry', '{n} entries'), time }), hour, () => {
      alsoUndoable?.()
      addFoodLogs(entries)
    })
    if (clearPlate) setUI({ plate: [] })
    closeDrawer()
  }
  /** The plate is the only thing that logs several foods at once ([E-05]). */
  const logPlate = () => logItems(plate, { clearPlate: true })

  /** New food / recipe: save it and open its page, ready to log. */
  const saveNew = (food: FoodItem) => {
    saveFood(food)
    setUI({ drawerEditor: null, drawerDetailId: food.id, drawerDetailInitial: null })
    setMode('search')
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
    logItems(
      parts.map((p) => ({ key: newId(), food: p.food, amount: String(p.qty), portion: p.portion })),
      { alsoUndoable: () => markMealLogged(m.id, date, hour ?? undefined) },
    )
  }

  const savePlateAsMeal = (name: string) => {
    // Quick entries have no food, so they can't be part of a saved meal.
    const parts = plate.flatMap((i) => (i.food ? [{ food: i.food, qty: parseNum(i.amount) ?? 0, portion: i.portion }] : []))
    saveMeal(mealFromParts(newId(), name, parts))
    showToast(t('Meal “{name}” saved', { name }))
  }

  const closeEditor = () => setUI({ drawerEditor: null, drawerPicking: false, drawerDetailId: editor?.foodId ?? null })

  const rescan = () => {
    setScan({ state: 'scanning' })
    setScanKey((k) => k + 1)
  }

  const page = plateEdit
    ? plateEdit.quick
      ? 'plateQuick'
      : 'plateFood'
    : plateOpen && plate.length
      ? 'plate'
      : detail
        ? 'detail'
        : meal
          ? 'meal'
          : editor?.kind === 'recipe'
            ? 'recipe'
            : 'search'
  // One button top left: "✕" on the search page, "‹" (one step back) on every page the logger itself shows on top.
  const back =
    page === 'detail'
      ? { label: t('Back to search'), onClick: backToSearch }
      : page === 'plate'
        ? { label: t('Back'), onClick: () => setUI({ drawerPlateOpen: false }) }
        : page === 'plateFood' || page === 'plateQuick'
          ? { label: t('Back'), onClick: () => setUI({ drawerPlateEdit: null }) }
          : page === 'search' && !editor && mode !== 'search'
            ? { label: t('Back to search'), onClick: () => setMode('search') }
            : undefined
  const updatePlateItem = (patch: Partial<PlateItem>) => {
    setUI({ plate: useUI.getState().plate.map((i) => (i.key === plateEditKey ? { ...i, ...patch } : i)), drawerPlateEdit: null })
  }
  const others = plateEdit ? plate.filter((i) => i.key !== plateEdit.key) : plate
  // The plate footer shows on every logger page while something is on it — not in editors and not while one of its
  // lines is being changed (that page has its own "Apply").
  const footer =
    page === 'plate' ? (
      <div className="px-4 py-3">
        <PlateLogButton items={plate} time={time} onLog={logPlate} className="w-full" />
      </div>
    ) : page === 'plateFood' || page === 'plateQuick' || page === 'recipe' || editor ? undefined : (
      <PlateFooter items={plate} time={time} onOpen={() => setUI({ drawerPlateOpen: true })} onLog={logPlate} />
    )

  return (
    <Sheet
      open
      onClose={closeDrawer}
      title={t('Log food')}
      back={back}
      right={<TimeChip date={date} hour={hour} onChange={(d, h) => setUI({ selectedDate: d, drawerHour: h, selection: null })} />}
      footer={plate.length ? footer : undefined}
    >
      {page === 'detail' && detail && (
        <FoodDetail
          key={detail.id}
          food={detail}
          initial={detailInitial?.foodId === detail.id ? detailInitial : defaultAmount(detail)}
          actions={foodActions(detail)}
          onFavorite={() => toggleFavorite(detail)}
          onAdd={(amount, portion) => {
            addToPlate(detail, { amount, portion })
            backToSearch()
            showToast(t('{name} added to plate', { name: detail.name }))
          }}
          onLog={(amount, portion) => logItems([{ key: newId(), food: detail, amount: String(amount), portion }])}
          plate={{ count: plate.length, totals: plateTotals }}
        />
      )}

      {page === 'plate' && (
        <PlatePage items={plate} onEdit={(it) => setUI({ drawerPlateEdit: it.key })} onSaveMeal={savePlateAsMeal} defaultMealName={defaultMealName(hour)} />
      )}

      {page === 'plateFood' && plateEdit?.food && (
        <FoodDetail
          key={plateEdit.key}
          mode="plate"
          food={plateEdit.food}
          initial={{ amount: parseNum(plateEdit.amount) ?? 0, portion: plateEdit.portion }}
          actions={foodActions(plateEdit.food)}
          onFavorite={() => toggleFavorite(plateEdit.food!)}
          onAdd={() => {}}
          onLog={() => {}}
          onApply={(amount, portion) => updatePlateItem({ amount: String(amount), portion })}
          plate={{ count: others.length, totals: plateNutrients(others) }}
        />
      )}

      {page === 'plateQuick' && plateEdit?.quick && (
        <>
          <SubHeader title={t('Quick entry')} />
          <QuickAdd key={plateEdit.key} initial={plateEdit.quick} submitLabel={t('Apply')} onSubmit={(quick) => updatePlateItem({ quick })} />
        </>
      )}

      {page === 'meal' && meal && (
        <MealDetail key={meal.id} meal={meal} onBack={() => setUI({ drawerMealId: null })} onAdd={() => addMeal(meal)} onLog={() => logMeal(meal)} />
      )}

      {page === 'recipe' && <RecipeBuilder key={editing?.id ?? 'new'} initial={editing} onSave={editing ? saveEdited : saveNew} onCancel={closeEditor} />}

      {page === 'search' && (
        <>
          {editor?.kind === 'food' && (
            <CustomFoodEditor
              key={editing?.id ?? 'new'}
              barcode={editor.barcode}
              name={editor.name}
              initial={editing}
              onSave={editing ? saveEdited : saveNew}
              onCancel={closeEditor}
            />
          )}

          {!editor && mode === 'scan' && (
            <>
              <SubHeader title={t('Scan barcode')} />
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
                            const last = items.map((x) => x.food?.id).lastIndexOf(scan.food.id)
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
            </>
          )}

          {!editor && mode === 'quick' && (
            <>
              <SubHeader title={t('Quick entry')} />
              <QuickAdd
                submitLabel={plate.length ? t('Add to plate ({n})', { n: plate.length + 1 }) : t('Log · {time}', { time })}
                onSubmit={(v) => {
                  if (plate.length) {
                    // With a plate, the quick entry becomes one of its lines and is logged with it ([E-05], [Q-02]).
                    addQuickToPlate(v)
                    setMode('search')
                    showToast(t('{name} added to plate', { name: v.name.trim() || t('Quick Add') }))
                    return
                  }
                  undoableLog(t('{n} {unit} at {time}', { n: fmtE(v.calories), time }), hour, () => addFoodLogs([quickAddEntry(v, date, time, newId())]))
                  closeDrawer()
                }}
              />
            </>
          )}

          {!editor && mode === 'search' && (
            <CatalogSearch
              onPick={(f) => addToPlate(f)}
              onUnpick={(f) => setPlate(useUI.getState().plate.filter((i) => i.food?.id !== f.id))}
              onOpen={openFood}
              onOpenMeal={(m) => setUI({ drawerMealId: m.id })}
              onAddMeal={addMeal}
              suggestions={suggestions}
              hour={hour}
              onPickSuggestion={(sg) => addToPlate(sg.food, { amount: sg.qty, portion: sg.portion })}
              yesterday={{
                count: yesterdayEntries.length,
                kcal: yesterdayEntries.reduce((a, e) => a + (e.calories ?? 0), 0),
                onCopy: () => {
                  undoableLog(t('Copied {items} from yesterday', { items: tn(yesterdayEntries.length, '{n} entry', '{n} entries') }), hour, () =>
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
              onCreateFood={(name) => setUI({ drawerEditor: { kind: 'food', name } })}
              onCreateRecipe={() => setUI({ drawerEditor: { kind: 'recipe' } })}
              onScan={() => setMode('scan')}
              onQuick={() => setMode('quick')}
              filter={filter}
              onFilter={setFilter}
              autoFocus={suggestions.length === 0 && yesterdayEntries.length === 0}
            />
          )}
        </>
      )}
    </Sheet>
  )
}
