import type { StoreApi } from 'zustand'
import type { UIState } from './useUI'

/**
 * Android / browser back button: every open UI layer (sheet, editor, detail page, "More" sub-page)
 * owns one history entry. Back closes the topmost layer; closing a layer in the UI pops its entry,
 * so the history never fills up with stale states. Runs as a store subscription (not a React effect),
 * which keeps it independent of re-renders and StrictMode double effects.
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
>

/** Number of layers currently stacked on top of the base tab view. */
export function countLayers(s: UI): number {
  return (
    (s.drawerHour != null ? 1 + (s.drawerDetailId ? 1 : 0) + (s.drawerMealId ? 1 : 0) + (s.drawerEditor ? 1 : 0) + (s.drawerPicking ? 1 : 0) : 0) +
    (s.sheet ? 1 : 0) +
    (s.editEntryId ? 1 : 0) +
    (s.editWeighIn ? 1 : 0) +
    (s.editNutritionDay ? 1 : 0) +
    (s.selection != null ? 1 : 0) +
    (s.detail ? (s.prevDetail ? 2 : 1) : 0) +
    (s.morePage ? 1 : 0)
  )
}

/** State patch that closes the topmost layer (editors above sheets above the drawer above pages). */
export function closeTopLayer(s: UI): Partial<UIState> | null {
  if (s.editEntryId) return { editEntryId: null }
  if (s.editWeighIn) return { editWeighIn: null }
  if (s.editNutritionDay) return { editNutritionDay: null }
  if (s.sheet) return { sheet: null }
  if (s.drawerHour != null) {
    // Inside the drawer: ingredient picker → editor (back to the edited food's page) → food page → drawer.
    if (s.drawerPicking) return { drawerPicking: false }
    if (s.drawerEditor) return { drawerEditor: null, drawerDetailId: s.drawerEditor.foodId ?? null }
    if (s.drawerDetailId) return { drawerDetailId: null }
    if (s.drawerMealId) return { drawerMealId: null }
    return { drawerHour: null }
  }
  if (s.selection != null) return { selection: null }
  if (s.detail) return { detail: s.prevDetail, prevDetail: null }
  if (s.morePage) return { morePage: null }
  return null
}

interface WindowLike {
  history: Pick<History, 'pushState' | 'go'>
  addEventListener(type: 'popstate', fn: () => void): void
  removeEventListener(type: 'popstate', fn: () => void): void
}

export function installBackButton(store: StoreApi<UIState>, win: WindowLike = window): () => void {
  let depth = countLayers(store.getState())
  for (let i = 0; i < depth; i++) win.history.pushState({ openmacro: true }, '')
  /** popstate events we caused ourselves (UI-initiated close) and must ignore. */
  let ignorePops = 0

  const unsubscribe = store.subscribe((s) => {
    const next = countLayers(s)
    if (next > depth) {
      for (let i = depth; i < next; i++) win.history.pushState({ openmacro: true }, '')
    } else if (next < depth) {
      ignorePops += depth - next
      win.history.go(-(depth - next))
    }
    depth = next
  })

  const onPop = () => {
    if (ignorePops > 0) {
      ignorePops--
      return
    }
    const patch = closeTopLayer(store.getState())
    if (!patch) return // nothing open: the browser leaves the app as usual
    depth-- // the browser already removed this layer's entry
    store.getState().set(patch)
  }
  win.addEventListener('popstate', onPop)

  return () => {
    unsubscribe()
    win.removeEventListener('popstate', onPop)
  }
}
