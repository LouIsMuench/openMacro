import type { StoreApi } from 'zustand'
import type { UIState } from './useUI'

/**
 * Android / browser back button: every open UI layer (sheet, editor, detail page, "More" sub-page,
 * component-local overlays such as the numpad, and a tab other than the food log) owns one history entry.
 * Back closes the topmost layer; closing a layer in the UI pops its entry, so the history never fills up
 * with stale states. Runs as a store subscription (not a React effect), which keeps it independent of
 * re-renders and StrictMode double effects.
 *
 * History navigation is asynchronous and `history.go(-n)` fires a single popstate however large n is,
 * so at most one go() is in flight at a time; pushes wait until it has landed. The number of entries we
 * own (`hist`) is tracked separately from the number of open layers, and the two are reconciled after
 * every change and every popstate.
 */

type UI = Pick<
  UIState,
  | 'drawerHour'
  | 'drawerDetailId'
  | 'drawerMealId'
  | 'drawerEditor'
  | 'drawerPicking'
  | 'sheet'
  | 'editEntryId'
  | 'editWeighIn'
  | 'editNutritionDay'
  | 'selection'
  | 'detail'
  | 'prevDetail'
  | 'morePage'
> &
  Partial<Pick<UIState, 'view' | 'overlays' | 'drawerPlateOpen' | 'drawerPlateEdit' | 'target'>>

/** The tab the app starts on; back on any other tab returns here before leaving the app. */
export const HOME_VIEW = 'foodlog'

/** Number of layers currently stacked on top of the base tab view. */
export function countLayers(s: UI): number {
  return (
    (s.overlays?.length ?? 0) +
    (s.drawerHour != null
      ? 1 +
        (s.drawerDetailId ? 1 : 0) +
        (s.drawerMealId ? 1 : 0) +
        (s.drawerEditor ? 1 : 0) +
        (s.drawerPicking ? 1 : 0) +
        (s.drawerPlateOpen ? 1 : 0) +
        (s.drawerPlateEdit ? 1 : 0)
      : 0) +
    (s.sheet ? 1 : 0) +
    (s.target ? 1 : 0) +
    (s.editEntryId ? 1 : 0) +
    (s.editWeighIn ? 1 : 0) +
    (s.editNutritionDay ? 1 : 0) +
    (s.selection != null ? 1 : 0) +
    (s.detail ? (s.prevDetail ? 2 : 1) : 0) +
    (s.morePage ? 1 : 0) +
    (s.view != null && s.view !== HOME_VIEW ? 1 : 0)
  )
}

/**
 * State patch that closes the topmost store-driven layer (editors above sheets above the drawer above
 * pages above the tab). Component overlays sit above all of these and are handled by `closeTop`.
 */
export function closeTopLayer(s: UI): Partial<UIState> | null {
  if (s.target) return { target: null }
  if (s.editEntryId) return { editEntryId: null }
  if (s.editWeighIn) return { editWeighIn: null }
  if (s.editNutritionDay) return { editNutritionDay: null }
  if (s.sheet) return { sheet: null }
  if (s.drawerHour != null) {
    // Inside the drawer: ingredient picker → editor (back to the edited food's page) → plate line → plate → food page → drawer.
    if (s.drawerPicking) return { drawerPicking: false }
    if (s.drawerEditor) return { drawerEditor: null, drawerDetailId: s.drawerEditor.foodId ?? null }
    if (s.drawerPlateEdit) return { drawerPlateEdit: null }
    if (s.drawerPlateOpen) return { drawerPlateOpen: false }
    if (s.drawerDetailId) return { drawerDetailId: null }
    if (s.drawerMealId) return { drawerMealId: null }
    return { drawerHour: null }
  }
  if (s.selection != null) return { selection: null }
  if (s.detail) return { detail: s.prevDetail, prevDetail: null }
  if (s.morePage) return { morePage: null }
  if (s.view != null && s.view !== HOME_VIEW) return { view: HOME_VIEW }
  return null
}

/** Close callbacks of component-local overlays (see components/useBackLayer), keyed by their id in `overlays`. */
const overlayClosers = new Map<string, () => void>()

export function registerOverlay(store: StoreApi<UIState>, id: string, close: () => void) {
  overlayClosers.set(id, close)
  const { overlays } = store.getState()
  if (!overlays.includes(id)) store.getState().set({ overlays: [...overlays, id] })
}

export function unregisterOverlay(store: StoreApi<UIState>, id: string) {
  overlayClosers.delete(id)
  const { overlays } = store.getState()
  if (overlays.includes(id)) store.getState().set({ overlays: overlays.filter((x) => x !== id) })
}

/** Closes the topmost layer of any kind. Returns false when nothing is open. */
export function closeTop(store: StoreApi<UIState>): boolean {
  const s = store.getState()
  const top = s.overlays.at(-1)
  if (top) {
    const close = overlayClosers.get(top)
    unregisterOverlay(store, top)
    close?.()
    return true
  }
  const patch = closeTopLayer(s)
  if (!patch) return false
  s.set(patch)
  return true
}

interface WindowLike {
  history: Pick<History, 'pushState' | 'go'>
  addEventListener(type: 'popstate', fn: () => void): void
  removeEventListener(type: 'popstate', fn: () => void): void
}

export interface BackButton {
  /** Hardware back (Android app): steps back through history when we own entries, else closes directly. Returns false when nothing is open. */
  back(): boolean
  dispose(): void
}

export function installBackButton(store: StoreApi<UIState>, win: WindowLike = window): BackButton {
  /** History entries we pushed above the app's base entry. */
  let hist = 0
  /** A history.go(-n) of ours whose popstate has not arrived yet. */
  let inFlight = false

  const sync = () => {
    if (inFlight) return
    const want = countLayers(store.getState())
    if (want > hist) {
      for (; hist < want; hist++) win.history.pushState({ openmacro: true }, '')
    } else if (want < hist) {
      const n = hist - want
      hist = want
      inFlight = true
      win.history.go(-n)
    }
  }

  const unsubscribe = store.subscribe(sync)
  sync()

  const onPop = () => {
    if (inFlight) {
      // Our own go() landed; catch up with whatever changed meanwhile.
      inFlight = false
      sync()
      return
    }
    if (hist === 0) return // past the app's entries: the browser leaves the app as usual
    hist-- // the browser already removed this layer's entry
    closeTop(store)
    sync()
  }
  win.addEventListener('popstate', onPop)

  return {
    back() {
      if (countLayers(store.getState()) === 0) return false
      if (hist > 0 && !inFlight) win.history.go(-1)
      else closeTop(store) // history out of reach (navigation in flight): close directly, sync() catches up
      return true
    },
    dispose() {
      unsubscribe()
      win.removeEventListener('popstate', onPop)
    },
  }
}
