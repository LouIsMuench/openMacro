import { create } from 'zustand'
import type { SyncStatus } from '../lib/api'
import { todayISO } from '../lib/dates'
import type { ParseItem } from '../lib/ai/schemas'
import type { FoodItem, ISODate, Nutrients, Portion } from '../lib/types'

export type View = 'dashboard' | 'foodlog' | 'strategy' | 'more'
export type Detail =
  | 'expenditure'
  | 'weight'
  | 'weights'
  | 'nutrition'
  | 'nutrients'
  | 'body'
  | 'nutrient'
  | 'macros'
  | 'steps'
  | 'scale'
  | 'goal'
  | 'weighins'
  | 'logging'
  | null
export type DrawerTab = 'scan' | 'quick' | 'search' | 'recipes' | 'newRecipe' | 'newFood'
export type SheetKind = 'quickActions' | 'weight' | 'day' | 'hour' | 'goal' | 'program' | 'checkin' | 'dietbreak' | 'opengym' | 'whatfits' | null
export type MorePage =
  | 'foods'
  | 'import'
  | 'backup'
  | 'sync'
  | 'health'
  | 'reminders'
  | 'algorithm'
  | 'device'
  | 'appearance'
  | 'units'
  | 'logging'
  | 'ai'
  | null

/** Entries waiting for "Where to?": copy or move them to a day and hour ([C-03]). */
export interface TargetRequest {
  ids: string[]
  mode: 'copy' | 'move'
  label: string
}

/** Values of a quick entry (no food, just energy and macros). */
export interface QuickValues {
  name: string
  calories: number
  protein: number
  carbs: number
  fat: number
}

/**
 * A line on the plate (multi-add): a food with its amount as typed and its unit, or a quick entry (`quick`, then
 * `food` is absent and amount/portion are unused).
 */
export interface PlateItem {
  key: string
  food?: FoodItem
  amount: string
  portion: Portion
  quick?: QuickValues
}

/** Editor inside the food drawer; with `foodId` it edits that catalog item and returns to its detail page. */
/** Values a new food starts with (from a journal entry or a label photo); the editor treats them as unsaved. */
export interface FoodPrefill {
  name?: string
  brand?: string
  barcode?: string
  per100g?: Partial<Nutrients>
  portions?: Portion[]
  liquid?: boolean
  micros100g?: Record<string, number>
  /** Read from a label photo (F2): the hint above the fields, plausibility hints, and fields to check. */
  fromPhoto?: boolean
  hints?: string[]
  flags?: Partial<Record<FoodField, string>>
}
/** One line of "Check the suggestion" (F1): found, open choice, or not found (skipped unless replaced). */
export interface ReviewLine {
  key: string
  /** The words of the answer the line came from ("2 Eier"). */
  source: string
  name: string
  item: ParseItem
  status: 'found' | 'ambiguous' | 'missing'
  food?: FoodItem
  amount?: number
  portion?: Portion
  quick?: QuickValues
  candidates?: FoodItem[]
}
/** "Describe what you ate" in the logger: the text (always kept), the checked lines, a line being replaced. */
export interface DescribeState {
  page: 'describe' | 'review'
  text: string
  lines: ReviewLine[]
  hourHint: number | null
  replacing: string | null
}

/** Editor fields a hint can point at. */
export type FoodField = 'name' | 'brand' | 'kcal' | 'protein' | 'fat' | 'carbs' | 'units'
export type DrawerEditor =
  | { kind: 'food'; foodId?: string; barcode?: string; name?: string; prefill?: FoodPrefill; stamp?: number }
  | { kind: 'recipe'; foodId?: string; fromPlate?: boolean }

/** Optional toast button, e.g. "Undo". */
export interface ToastAction {
  label: string
  run(): void
}

/** Ephemeral UI state — never persisted, never synced. */
export interface UIState {
  /** Persisted state has been loaded from IndexedDB. */
  hydrated: boolean
  /** `navigator.storage.persist()` was granted. */
  storagePersisted: boolean | null
  /** /local_seed.json exists (dev server only). */
  devSeedAvailable: boolean
  view: View
  /** Full-screen analytics page on top of the dashboard. */
  detail: Detail
  /** Detail page to return to (e.g. Expenditure → Nutrition Data → back). */
  prevDetail: Detail
  /** Which nutrient the 'nutrient' detail shows (protein, fat, carbs, calories or a micronutrient key). */
  detailKey: string | null
  /** Day the weight sheet opens on (`null` = today). */
  weightDate: ISODate | null
  /** Weight sheet opened from the steps chip: steps get the focus and no weight is suggested. */
  weightFocus: 'weight' | 'steps'
  /** "date-hour" whose usual-meal card was hidden. */
  nextMealDismissed: string | null
  /** Data manager edit sheets: weigh-in date (or 'new') / nutrition day. */
  editWeighIn: ISODate | 'new' | null
  editNutritionDay: ISODate | null
  morePage: MorePage
  sheet: SheetKind
  /** Timeline entry whose edit sheet is open. */
  editEntryId: string | null
  selectedDate: ISODate
  /** Food drawer: `null` = closed, otherwise the hour new entries are logged at. */
  drawerHour: number | null
  drawerTab: DrawerTab
  /** Food drawer pages on top of the tabs — each is a back-button layer. */
  drawerDetailId: string | null
  /** Amount the open food page starts with instead of the food's default (e.g. its usual amount). */
  drawerDetailInitial: { foodId: string; amount: number; portion: Portion } | null
  /** Saved meal whose page is open in the drawer. */
  drawerMealId: string | null
  drawerEditor: DrawerEditor | null
  /** Ingredient picker on top of the recipe builder. */
  drawerPicking: boolean
  /** The plate as its own page in the logger (a back-button layer). */
  drawerPlateOpen: boolean
  /** Plate line being changed (its food page or quick entry, with one "Apply" button). */
  drawerPlateEdit: string | null
  /** Entries just put on the timeline: the food log scrolls to their hour and highlights them briefly ([E-11]). */
  justLogged: { ids: string[]; hour: number; at: number } | null
  /** Survives closing the drawer (until logged or cleared), so an accidental close loses nothing. */
  plate: PlateItem[]
  /** "Where to?" sheet for copying / moving entries (a back-button layer). */
  target: TargetRequest | null
  /** Journal entry being changed on its food page in the logger (nothing applies before "Save"). */
  drawerEditEntryId: string | null
  /** Timeline multi-select: selected entry ids, `null` = not selecting (a back-button layer). */
  selection: string[] | null
  /** Component-local overlays (numpad, local sheets) — each a back-button layer, topmost last. */
  overlays: string[]
  /** Hour whose menu sheet (`sheet: 'hour'`) is open. */
  sheetHour: number | null
  toast: { id: number; text: string; action?: ToastAction } | null
  /** "What leaves this device" (AI): open, with the action waiting for the consent (none when opened to read). */
  aiConsent: { next?: () => void } | null
  /** F1 "Describe" in the logger (a back-button layer). */
  drawerDescribe: DescribeState | null
  /** "Photograph the nutrition table" (F2), with the barcode of an unknown scan. */
  labelPhoto: { barcode?: string } | null
  sync: SyncStatus
  /** Automatic folder backup could not run (permission lost after a restart, or a write error). */
  autoBackupStatus: 'needs-permission' | 'error' | null
  /** Result of the last automatic Health Connect import (shown quietly at the top of More, never as a toast). */
  healthStatus: { ok: boolean; text: string | null } | null
  set(patch: Partial<Omit<UIState, 'set'>>): void
  setView(view: View): void
  openDetail(detail: Exclude<Detail, null>, key?: string): void
  /** Weight sheet for a day (default today). */
  openWeight(date?: ISODate, focus?: 'weight' | 'steps'): void
  closeDetail(): void
  selectDate(date: ISODate): void
  openDrawer(hour?: number, tab?: DrawerTab): void
  /** "+": the logger on the food log — today when coming from another tab, else the day shown there. */
  logFood(tab?: DrawerTab, hour?: number): void
  closeDrawer(): void
  openSheet(sheet: SheetKind): void
  /** Opens "Where to?" for these entries. */
  openTarget(target: TargetRequest): void
  /** Starts selecting with this entry, or toggles it while selecting. */
  toggleSelected(id: string): void
  showToast(text: string, action?: ToastAction): void
  setSync(sync: SyncStatus): void
}

/** Default hour for "+": the current hour, clamped into the 06–23 timeline. */
export const defaultLogHour = (now = new Date()) => Math.min(23, Math.max(6, now.getHours()))

export const useUI = create<UIState>()((set, get) => ({
  hydrated: false,
  storagePersisted: null,
  devSeedAvailable: false,
  view: 'foodlog',
  detail: null,
  prevDetail: null,
  detailKey: null,
  weightDate: null,
  weightFocus: 'weight',
  nextMealDismissed: null,
  editWeighIn: null,
  editNutritionDay: null,
  morePage: null,
  sheet: null,
  editEntryId: null,
  selectedDate: todayISO(),
  drawerHour: null,
  drawerTab: 'search',
  drawerDetailId: null,
  drawerDetailInitial: null,
  drawerMealId: null,
  drawerEditor: null,
  drawerPicking: false,
  drawerPlateOpen: false,
  drawerPlateEdit: null,
  justLogged: null,
  plate: [],
  target: null,
  drawerEditEntryId: null,
  selection: null,
  overlays: [],
  sheetHour: null,
  toast: null,
  aiConsent: null,
  labelPhoto: null,
  drawerDescribe: null,
  sync: { state: 'local' },
  autoBackupStatus: null,
  healthStatus: null,
  set: (patch) => set(patch),
  setView: (view) => set({ view, detail: null, prevDetail: null, morePage: null, selection: null }),
  openDetail: (detail, key) => set((s) => ({ detail, prevDetail: s.detail, ...(key != null ? { detailKey: key } : {}) })),
  openWeight: (date, focus = 'weight') => set({ sheet: 'weight', weightDate: date ?? null, weightFocus: focus }),
  closeDetail: () => set((s) => ({ detail: s.prevDetail, prevDetail: null })),
  selectDate: (selectedDate) => set({ selectedDate, selection: null }),
  openDrawer: (hour, tab = 'search') =>
    set({
      drawerHour: hour ?? defaultLogHour(),
      drawerTab: tab,
      sheet: null,
      drawerDetailId: null,
      drawerDetailInitial: null,
      drawerMealId: null,
      drawerPicking: false,
      drawerPlateOpen: false,
      drawerPlateEdit: null,
      drawerEditEntryId: null,
      drawerDescribe: null,
      drawerEditor: tab === 'newRecipe' ? { kind: 'recipe' } : tab === 'newFood' ? { kind: 'food' } : null,
    }),
  logFood: (tab, hour) => {
    const s = get()
    if (s.view !== 'foodlog') s.selectDate(todayISO())
    s.setView('foodlog')
    get().openDrawer(hour ?? defaultLogHour(), tab)
  },
  closeDrawer: () =>
    set({
      drawerHour: null,
      drawerDetailId: null,
      drawerDetailInitial: null,
      drawerMealId: null,
      drawerEditor: null,
      drawerPicking: false,
      drawerPlateOpen: false,
      drawerPlateEdit: null,
      drawerEditEntryId: null,
      drawerDescribe: null,
    }),
  openSheet: (sheet) => set({ sheet }),
  openTarget: (target) => set({ target, selection: null }),
  toggleSelected: (id) =>
    set((s) => ({
      selection: s.selection == null ? [id] : s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id],
    })),
  showToast: (text, action) => set({ toast: { id: Date.now(), text, action } }),
  setSync: (sync) => set({ sync }),
}))
