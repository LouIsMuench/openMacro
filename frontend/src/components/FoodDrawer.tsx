import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayISO } from '../lib/dates'
import { defaultAmount, hourOf, lastAmount, startAmount, hourToTime, plateEntry, plateNutrients, quickAddEntry } from '../lib/foodLog'
import { defaultMealName, mealFromParts, mealToParts } from '../lib/meals'
import { restOf } from '../lib/ai/quick'
import { fittingFoods } from '../lib/fits'
import { sameHourYesterday, suggestFoods } from '../lib/suggestions'
import { fmtE, parseNum } from '../lib/format'
import { fetchOffProduct, findByBarcode } from '../lib/openFoodFacts'
import type { FoodItem, ISODate, Portion, SavedMeal } from '../lib/types'
import { entryFood } from '../store/editEntry'
import { DiscardSheet } from './ConfirmSheet'
import { entryMenu } from './entryMenu'
import { newId, useStore } from '../store/useStore'
import { undoable, undoableLog } from '../store/undo'
import { type QuickValues, type ReviewLine, useUI, type PlateItem } from '../store/useUI'
import { haptic } from './motion'
import { Notice } from './ui/Notice'
import { useOnline } from '../store/online'
import { useDayTargets, useDayTotals } from '../store/selectors'
import { useAiAvailable } from '../platform/ai'
import { IconCamera } from './icons'
import { CatalogSearch, type CatalogFilter } from './drawer/CatalogSearch'
import { foodActions, leaveRemovedFood, toggleFavorite, undoableInDrawer } from './drawer/foodActions'
import { FoodDetail } from './drawer/FoodDetail'
import { PlateFooter, PlateLogButton, PlatePage } from './drawer/Plate'
import { addQuickToPlate, addToPlate } from './drawer/plateActions'
import { QuickAdd } from './drawer/QuickAdd'
import { TimeChip } from './drawer/TimeChip'
import { useBackLayer } from './useBackLayer'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n'

// Recipe editor and AI pages are loaded when first opened (start bundle budget, scripts/check-bundle.mjs).
/** Drawer pages outside the startup bundle; `preloadDrawer` fetches them when the app is idle, so they also open offline. */
const pages = {
  scanner: () => import('./BarcodeScanner'),
  meal: () => import('./drawer/MealDetail'),
  editor: () => import('./drawer/FoodEditor'),
  recipe: () => import('./drawer/RecipeBuilder'),
}
export const preloadDrawer = () => Promise.all(Object.values(pages).map((load) => load()))

const BarcodeScanner = lazy(() => pages.scanner().then((m) => ({ default: m.BarcodeScanner })))
const MealDetail = lazy(() => pages.meal().then((m) => ({ default: m.MealDetail })))
const CustomFoodEditor = lazy(() => pages.editor().then((m) => ({ default: m.CustomFoodEditor })))
const RecipeBuilder = lazy(() => pages.recipe().then((m) => ({ default: m.RecipeBuilder })))
const DescribeFlow = lazy(() => import('./ai/DescribeFlow').then((m) => ({ default: m.DescribeFlow })))

/** Pages of the logger below the food/meal pages: the search (start), and the scan and quick-entry sub-pages. */
type Mode = 'search' | 'scan' | 'quick'
/** What the logger shows (see `PAGES` in `FoodDrawer`). */
type Page = 'edit' | 'plateQuick' | 'plateFood' | 'plate' | 'detail' | 'meal' | 'recipe' | 'food' | 'describe' | 'search'
type SheetBack = { label: string; onClick(): void }
type ScanState = { state: 'scanning' } | { state: 'looking'; code: string } | { state: 'not_found'; code: string } | { state: 'error'; code: string }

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
  // Editing a journal entry on its food page ([C-01], [C-02]): day, hour and amount are a draft until "Save".
  const editId = useUI((s) => s.drawerEditEntryId)
  const editing = useStore((s) => (editId ? s.foodLogs.find((l) => l.id === editId) : undefined))
  const editFood = useStore((s) => (editing ? entryFood(editing, s.foods) : undefined))
  const [editWhen, setEditWhen] = useState<{ date: ISODate; hour: number } | null>(null)
  const editDraft = useRef<{ qty: number; portion: Portion } | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const picking = useUI((s) => s.drawerPicking)
  const [editorDirty, setEditorDirty] = useState(false)
  const [confirmDraft, setConfirmDraft] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: start the draft once per edited entry
  useEffect(() => {
    editDraft.current = null
    setEditWhen(editing ? { date: editing.date, hour: hourOf(editing.time) } : null)
  }, [editId])
  const detailId = useUI((s) => s.drawerDetailId)
  const detailInitial = useUI((s) => s.drawerDetailInitial)
  // Looked up live, so favorites/edits show at once and a deleted food closes its page.
  const detail = useStore((s) => (detailId ? s.foods.find((f) => f.id === detailId) : undefined)) ?? null
  const mealId = useUI((s) => s.drawerMealId)
  const meal = useStore((s) => (mealId ? s.meals.find((m) => m.id === mealId) : undefined)) ?? null
  const editorFood = useStore((s) => (editor?.foodId ? s.foods.find((f) => f.id === editor.foodId) : undefined))
  const { closeDrawer, set: setUI, showToast } = useUI.getState()
  const { addFoodLogs, saveFood, saveMeal, markMealLogged } = useStore.getState()

  const [mode, setMode] = useState<Mode>('search')
  const [filter, setFilter] = useState<CatalogFilter>('all')
  const [scan, setScan] = useState<ScanState>({ state: 'scanning' })
  const [scanKey, setScanKey] = useState(0)
  /** The running barcode lookup at Open Food Facts. */
  const lookup = useRef<AbortController | null>(null)
  const isOnline = useOnline()
  const aiOn = useAiAvailable()
  const describe = useUI((s) => s.drawerDescribe)
  const hasTargets = !!useDayTargets(todayISO())
  const replacingLine = describe?.replacing ? describe.lines.find((l) => l.key === describe.replacing) : undefined
  const plateTotals = useMemo(() => plateNutrients(plate), [plate])
  // The food page opens in grams, or as last time (only read when another food opens).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the food's id is the trigger, not every log change
  const detailStart = useMemo(() => (detail ? startAmount(detail, lastAmount(useStore.getState().foodLogs, detail)) : null), [detail?.id])
  const foodLogs = useStore((s) => s.foodLogs)
  const foods = useStore((s) => s.foods)
  const onPlate = useMemo(() => new Set(plate.flatMap((p) => (p.food ? [p.food.id] : []))), [plate])
  // "What fits?" without a model: foods from the own catalog for what is left today, the plate counted in.
  const dayTargets = useDayTargets(date)
  const eatenToday = useDayTotals(date)
  const fits = useMemo(() => {
    if (!dayTargets) return []
    const rest = restOf(dayTargets, {
      calories: eatenToday.calories + plateTotals.calories,
      protein: eatenToday.protein + plateTotals.protein,
      fat: eatenToday.fat + plateTotals.fat,
      carbs: eatenToday.carbs + plateTotals.carbs,
    })
    return fittingFoods(foods, rest, dayTargets, { limit: 4, skipIds: [...onPlate] }).fits
  }, [foods, dayTargets, eatenToday, plateTotals, onPlate])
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
  // F1 "Describe": review → describe → search; while a line is being replaced, back returns to the review.
  const describeBack = () => {
    const d = useUI.getState().drawerDescribe
    if (!d) return
    if (d.replacing) {
      setMode('search')
      setUI({ drawerDescribe: { ...d, replacing: null } })
    } else if (d.page === 'review') setUI({ drawerDescribe: { ...d, page: 'describe' } })
    else setUI({ drawerDescribe: null })
  }
  useBackLayer(open && !!describe && !detailId && !editor && !plateOpen && !plateEditKey, describeBack)
  /** A line of "Check the suggestion" is replaced by what was picked; back to the review. */
  const replaceLine = (patch: (l: ReviewLine) => ReviewLine) => {
    const d = useUI.getState().drawerDescribe
    if (!d?.replacing) return false
    setMode('search')
    setUI({ drawerDescribe: { ...d, replacing: null, lines: d.lines.map((l) => (l.key === d.replacing ? patch(l) : l)) }, drawerDetailId: null })
    return true
  }
  const replaceWithFood = (food: FoodItem) =>
    replaceLine((l) => {
      const { amount, portion } = defaultAmount(food)
      return { ...l, status: 'found', food, amount, portion, quick: undefined, candidates: undefined }
    })
  const replaceWithQuick = (quick: QuickValues) => replaceLine((l) => ({ ...l, status: 'found', quick, food: undefined, candidates: undefined }))
  const pickFood = (f: FoodItem, chosen?: { amount: number; portion: Portion }) => {
    if (!replaceWithFood(f)) addToPlate(f, chosen)
  }
  const openFood = (f: FoodItem) => (replaceWithFood(f) ? undefined : setUI({ drawerDetailId: f.id }))
  const backToSearch = () => setUI({ drawerDetailId: null })

  // biome-ignore lint/correctness/useExhaustiveDependencies: replaceWithFood reads the current UI state itself
  const onBarcode = useCallback(
    async (code: string) => {
      // A hit opens the product's page with its usual amount ([B-01]): log it there or put it on the plate (which
      // returns to the scanner, ready for the next one).
      // With "Put scans straight on the plate" (R27) the hit lands on the plate and the scanner keeps running.
      const show = (food: FoodItem) => {
        haptic()
        setScan({ state: 'scanning' })
        setScanKey((k) => k + 1)
        if (useUI.getState().drawerDescribe?.replacing) {
          replaceWithFood(food)
          return
        }
        if (useStore.getState().settings.scanToPlate) {
          const key = addToPlate(food)
          useUI.getState().showToast(t('{name} is on the plate', { name: food.name }), {
            label: t('Undo'),
            run: () => useUI.setState((s) => ({ plate: s.plate.filter((i) => i.key !== key) })),
          })
          return
        }
        useUI.getState().set({ drawerDetailId: food.id, drawerDetailInitial: null })
      }
      const local = findByBarcode(useStore.getState().foods, code)
      if (local) return show(local)
      // Offline: no request; the error page says the catalog does not know the code.
      if (!isOnline) return setScan({ state: 'error', code })
      setScan({ state: 'looking', code })
      lookup.current?.abort()
      const ctrl = new AbortController()
      lookup.current = ctrl
      const r = await fetchOffProduct(code, todayISO(), undefined, { signal: ctrl.signal })
      // Left the scan page or closed the logger meanwhile: the answer is dropped.
      if (ctrl.signal.aborted || r.status === 'aborted') return
      lookup.current = null
      if (r.status === 'found') {
        saveFood(r.food, { refresh: true }) // cache in IndexedDB for offline re-scans (keeps your units & corrections)
        show(findByBarcode(useStore.getState().foods, code) ?? r.food)
      } else if (r.status === 'not_found') setScan({ state: 'not_found', code })
      else setScan({ state: 'error', code })
    },
    [saveFood, isOnline],
  )
  // Leaving the scan page or closing the logger cancels a running lookup; the scanner starts fresh next time.
  useEffect(() => {
    if (open && mode === 'scan') return
    if (lookup.current) {
      lookup.current.abort()
      lookup.current = null
      setScan({ state: 'scanning' })
    }
  }, [open, mode])
  useEffect(() => () => lookup.current?.abort(), [])

  if (!open) return null
  const time = hourToTime(hour)

  /** Logs these lines at the selected hour and closes the logger; "Undo" removes the entries again. */
  const logItems = (items: PlateItem[], { clearPlate = false, alsoUndoable }: { clearPlate?: boolean; alsoUndoable?: () => void } = {}) => {
    const entries = items.map((i) => plateEntry(i, date, time, newId()))
    undoableLog(t('{items} at {time}', { items: tn(entries.length, '{n} entry', '{n} entries'), time }), hour, () => {
      alsoUndoable?.()
      addFoodLogs(entries)
    })
    if (clearPlate) setUI({ plate: [] })
    closeDrawer()
  }
  /** The plate is the only thing that logs several foods at once ([E-05]). */
  const logPlate = () => logItems(plate, { clearPlate: true })

  /** New food / recipe: save it and open its page, ready to log. "Undo" removes it again (its page goes back to search). */
  const saveNew = (food: FoodItem) => {
    undoableInDrawer(
      t('Saved'),
      () => {
        saveFood(food)
        setUI({ drawerEditor: null, drawerDetailId: food.id, drawerDetailInitial: null })
      },
      () => leaveRemovedFood(food.id, null),
    )
    setMode('search')
  }

  /** Edited food / recipe: save it and return to its page. */
  const saveEdited = (food: FoodItem) => {
    undoable(t('Saved'), () => saveFood(food))
    setUI({ drawerEditor: null, drawerDetailId: food.id })
  }

  /** All foods of a saved meal onto the plate (deleted foods are reported). "Undo" restores the plate as well. */
  const addMeal = (m: SavedMeal) => {
    const { parts, missing } = mealToParts(m, useStore.getState().foods)
    const before = useUI.getState().plate
    undoableInDrawer(
      `${t('{name} added to plate', { name: m.name })}${missing.length ? ` (${t('{n} no longer in your foods', { n: missing.length })})` : ''}`,
      () => {
        for (const p of parts) addToPlate(p.food, { amount: p.qty, portion: p.portion })
        markMealLogged(m.id, date, hour ?? undefined)
      },
      () => useUI.getState().set({ plate: before }),
    )
    setUI({ drawerMealId: null })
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
    undoable(t('Meal “{name}” saved', { name }), () => saveMeal(mealFromParts(newId(), name, parts)))
  }

  const closeEditor = () => {
    setEditorDirty(false)
    setUI({ drawerEditor: null, drawerPicking: false, drawerDetailId: editor?.foodId ?? null })
  }
  // Leaving an editor with something typed asks first ([R-03]).
  const leaveEditor = () => (editorDirty ? setConfirmDraft(true) : closeEditor())

  const rescan = () => {
    setScan({ state: 'scanning' })
    setScanKey((k) => k + 1)
  }

  // The page shown: the first that applies, top to bottom.
  const page: Page =
    (
      [
        ['edit', !!(editing && editFood)],
        ['plateQuick', !!plateEdit?.quick],
        ['plateFood', !!plateEdit],
        ['plate', plateOpen && plate.length > 0],
        ['detail', !!detail],
        ['meal', !!meal],
        ['recipe', editor?.kind === 'recipe'],
        ['food', editor?.kind === 'food'],
        ['describe', !!describe && !describe.replacing],
      ] as const
    ).find(([, on]) => on)?.[0] ?? 'search'
  const backFromPlateLine = { label: t('Back'), onClick: () => setUI({ drawerPlateEdit: null }) }
  const backFromEditor = { label: t('Back'), onClick: leaveEditor }
  const backFromDescribe = { label: t('Back'), onClick: describeBack }
  /**
   * Per page: the one button top left ("✕" when there is none, on the search page; "‹" one step back on every page the
   * logger shows on top), and the plate footer while something is on the plate ('log': only the log button; 'bar':
   * the plate with its total and the log button; none in editors and while a plate line is being changed — that page
   * has its own "Apply").
   */
  const PAGES: Record<Page, { back?: SheetBack; footer?: 'log' | 'bar' }> = {
    edit: {},
    plateQuick: { back: backFromPlateLine },
    plateFood: { back: backFromPlateLine },
    plate: { back: { label: t('Back'), onClick: () => setUI({ drawerPlateOpen: false }) }, footer: 'log' },
    detail: { back: { label: t('Back to search'), onClick: backToSearch }, footer: 'bar' },
    meal: { back: { label: t('Back to search'), onClick: () => setUI({ drawerMealId: null }) }, footer: 'bar' },
    recipe: { back: picking ? { label: t('Back to recipe'), onClick: () => setUI({ drawerPicking: false }) } : backFromEditor },
    food: { back: backFromEditor },
    describe: { back: backFromDescribe },
    search: {
      back: describe?.replacing ? backFromDescribe : mode !== 'search' ? { label: t('Back to search'), onClick: () => setMode('search') } : undefined,
      footer: 'bar',
    },
  }
  const { back, footer: footerKind } = PAGES[page]
  const editChanges = () => {
    if (!editing || !editWhen) return null
    const d = editDraft.current
    const amount =
      !!d && (d.qty !== editing.servingQty || d.portion.label !== (editing.servingSize ?? 'g') || d.portion.grams !== (editing.servingWeightG ?? 1))
    const when = editWhen.date !== editing.date || editWhen.hour !== hourOf(editing.time)
    return amount || when ? { amount, when } : null
  }
  const saveEdit = (qty: number, portion: Portion) => {
    if (!editing || !editWhen) return
    editDraft.current = { qty, portion }
    const changes = editChanges()
    const { id } = editing
    const where = editWhen
    closeDrawer()
    if (!changes) return
    useUI.getState().selectDate(where.date)
    const { setFoodLogPortion, moveFoodLogs } = useStore.getState()
    undoableLog(
      t('Saved'),
      where.hour,
      () => {
        if (changes.amount) setFoodLogPortion(id, qty, portion)
        if (changes.when) moveFoodLogs([id], where.date, hourToTime(where.hour))
      },
      [id],
    )
  }
  const updatePlateItem = (patch: Partial<PlateItem>) => {
    setUI({ plate: useUI.getState().plate.map((i) => (i.key === plateEditKey ? { ...i, ...patch } : i)), drawerPlateEdit: null })
  }
  const others = plateEdit ? plate.filter((i) => i.key !== plateEdit.key) : plate
  // An open editor hides the bar on every page, also when a food or meal page shows above it.
  const footer =
    footerKind === 'log' ? (
      <div className="px-4 py-3">
        <PlateLogButton items={plate} time={time} onLog={logPlate} className="w-full" />
      </div>
    ) : footerKind === 'bar' && !editor ? (
      <PlateFooter items={plate} time={time} onOpen={() => setUI({ drawerPlateOpen: true })} onLog={logPlate} />
    ) : undefined

  return (
    <Sheet
      open
      onClose={closeDrawer}
      title={t('Log food')}
      back={back}
      right={
        page === 'edit' && editWhen ? (
          <TimeChip date={editWhen.date} hour={editWhen.hour} onChange={(d, h) => setEditWhen({ date: d, hour: h })} />
        ) : (
          <TimeChip date={date} hour={hour} onChange={(d, h) => setUI({ selectedDate: d, drawerHour: h, selection: null })} />
        )
      }
      beforeClose={() => {
        // Unsaved changes on an edited entry: ask before throwing them away ([C-02]).
        if (page === 'edit' && editChanges()) {
          setConfirmDiscard(true)
          return false
        }
        if ((page === 'food' || page === 'recipe') && editorDirty) {
          setConfirmDraft(true)
          return false
        }
        return true
      }}
      footer={plate.length ? footer : undefined}
    >
      {page === 'detail' && detail && (
        <FoodDetail
          key={detail.id}
          food={detail}
          initial={detailInitial?.foodId === detail.id ? detailInitial : (detailStart ?? defaultAmount(detail))}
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

      {page === 'edit' && editing && editFood && (
        <>
          <FoodDetail
            key={editing.id}
            mode="edit"
            food={editFood}
            initial={{ amount: editing.servingQty ?? 0, portion: { label: editing.servingSize ?? 'g', grams: editing.servingWeightG ?? 1 } }}
            menuItems={entryMenu(editing, closeDrawer)}
            onFavorite={() => toggleFavorite(editFood)}
            onApply={saveEdit}
            onDraft={(qty, portion) => {
              editDraft.current = { qty, portion }
            }}
            replacing={{ calories: editing.calories ?? 0, protein: editing.protein ?? 0, fat: editing.fat ?? 0, carbs: editing.carbs ?? 0 }}
          />
          <DiscardSheet open={confirmDiscard} onClose={() => setConfirmDiscard(false)} onDiscard={closeDrawer} />
        </>
      )}

      {page === 'plate' && (
        <PlatePage
          items={plate}
          onEdit={(it) => setUI({ drawerPlateEdit: it.key })}
          onSaveMeal={savePlateAsMeal}
          onSaveRecipe={() => setUI({ drawerPlateOpen: false, drawerEditor: { kind: 'recipe', fromPlate: true } })}
          defaultMealName={defaultMealName(hour)}
        />
      )}

      {page === 'plateFood' && plateEdit?.food && (
        <FoodDetail
          key={plateEdit.key}
          mode="plate"
          food={plateEdit.food}
          initial={{ amount: parseNum(plateEdit.amount) ?? 0, portion: plateEdit.portion }}
          actions={foodActions(plateEdit.food)}
          onFavorite={() => toggleFavorite(plateEdit.food!)}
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
        <Suspense fallback={null}>
          <MealDetail key={meal.id} meal={meal} onAdd={() => addMeal(meal)} onLog={() => logMeal(meal)} withPlate={plate.length > 0} />
        </Suspense>
      )}

      {page === 'recipe' && editor?.kind === 'recipe' && (
        <Suspense fallback={null}>
          <RecipeBuilder
            key={editorFood?.id ?? 'new'}
            initial={editorFood}
            start={editor.fromPlate ? plate.flatMap((i) => (i.food ? [{ food: i.food, amount: i.amount, portion: i.portion }] : [])) : undefined}
            onSave={editorFood ? saveEdited : saveNew}
            onCancel={leaveEditor}
            onDirty={setEditorDirty}
          />
        </Suspense>
      )}

      {page === 'food' && editor?.kind === 'food' && (
        <Suspense fallback={null}>
          <CustomFoodEditor
            key={editorFood?.id ?? `new-${editor.stamp ?? 0}`}
            barcode={editor.barcode}
            name={editor.name}
            prefill={editor.prefill}
            onPhoto={aiOn && !editorFood ? () => setUI({ labelPhoto: { barcode: editor.barcode } }) : undefined}
            initial={editorFood}
            onSave={editorFood ? saveEdited : saveNew}
            onCancel={leaveEditor}
            onDirty={setEditorDirty}
          />
        </Suspense>
      )}

      <DiscardSheet draft open={confirmDraft} onClose={() => setConfirmDraft(false)} onDiscard={closeEditor} />

      {page === 'describe' && hour != null && (
        <Suspense fallback={null}>
          <DescribeFlow
            hour={hour}
            onSearch={() => setUI({ drawerDescribe: null })}
            onReplace={(key, how) => {
              const d = useUI.getState().drawerDescribe
              if (!d) return
              setUI({ drawerDescribe: { ...d, replacing: key } })
              setMode(how)
            }}
            onToPlate={(lines) => {
              for (const l of lines) {
                if (l.quick) addQuickToPlate(l.quick)
                else if (l.food && l.amount != null && l.portion) addToPlate(l.food, { amount: l.amount, portion: l.portion })
              }
              setUI({ drawerDescribe: null, drawerPlateOpen: true })
            }}
          />
        </Suspense>
      )}

      {page === 'search' && (
        <>
          {!editor && mode === 'scan' && (
            <>
              <SubHeader title={t('Scan barcode')} />
              <div className="space-y-3 p-4">
                {scan.state === 'scanning' ? (
                  // With a plate, its footer holds the one primary button (here and in the two ways on below).
                  <Suspense fallback={null}>
                    <BarcodeScanner key={scanKey} onDetected={(c) => void onBarcode(c)} primary={!plate.length} />
                  </Suspense>
                ) : (
                  // Unknown or not reachable ([B-02], [B-03]): plain words and the same two ways on, announced politely.
                  <div className="space-y-3" role="status">
                    {scan.state === 'looking' ? (
                      <p className="text-body text-muted">{t('Searching {code} …', { code: scan.code })}</p>
                    ) : (
                      <>
                        <Notice>
                          {scan.state === 'not_found'
                            ? t('No product found for {code}.', { code: scan.code })
                            : isOnline
                              ? t('The lookup did not answer.')
                              : t('Offline. Your catalog does not know this barcode.')}
                        </Notice>
                        {aiOn && (
                          <button className={`btn ${plate.length ? '' : 'btn-primary'} w-full`} onClick={() => setUI({ labelPhoto: { barcode: scan.code } })}>
                            <IconCamera width={20} height={20} aria-hidden />
                            {t('Photograph the nutrition table')}
                          </button>
                        )}
                        <div className="grid grid-cols-[2fr_3fr] gap-2">
                          <button className="btn" onClick={rescan}>
                            {t('Scan again')}
                          </button>
                          <button
                            className={`btn ${aiOn || plate.length ? '' : 'btn-primary'}`}
                            onClick={() => setUI({ drawerEditor: { kind: 'food', barcode: scan.code } })}
                          >
                            {t('Create as a food')}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <p className="text-label text-muted">{t('Looks in your catalog first, then online.')}</p>
              </div>
            </>
          )}

          {!editor && mode === 'quick' && (
            <>
              <SubHeader title={t('Quick entry')} />
              <QuickAdd
                key={describe?.replacing ?? 'quick'}
                initial={replacingLine ? { name: replacingLine.name, calories: 0, protein: 0, carbs: 0, fat: 0 } : undefined}
                submitLabel={replacingLine ? t('Apply') : plate.length ? t('Add to plate ({n})', { n: plate.length + 1 }) : t('Log · {time}', { time })}
                // With a plate, its footer holds the one primary button.
                primary={!plate.length}
                onSubmit={(v) => {
                  if (replaceWithQuick(v)) return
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
              key={describe?.replacing ?? 'search'}
              initialQuery={replacingLine?.name ?? ''}
              onDescribe={
                aiOn && !describe?.replacing
                  ? (text) => setUI({ drawerDescribe: { page: 'describe', text, lines: [], hourHint: null, replacing: null } })
                  : undefined
              }
              onWhatFits={aiOn && hasTargets && !describe?.replacing ? () => setUI({ sheet: 'whatfits' }) : undefined}
              onPick={(f) => pickFood(f)}
              onUnpick={(f) => setPlate(useUI.getState().plate.filter((i) => i.food?.id !== f.id))}
              onOpen={openFood}
              onOpenMeal={(m) => setUI({ drawerMealId: m.id })}
              onAddMeal={addMeal}
              suggestions={suggestions}
              fits={fits}
              hour={hour}
              onPickSuggestion={(sg) => pickFood(sg.food, { amount: sg.qty, portion: sg.portion })}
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
