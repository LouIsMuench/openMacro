import { describe, expect, it } from 'vitest'
import { countLayers, installBackButton, registerOverlay, unregisterOverlay } from './backButton'
import { useUI } from './useUI'

/**
 * Minimal fake of window.history: a stack plus ONE popstate per go(-n), like real browsers. With `async`,
 * go() lands later (on `flush()`), as in a real browser, so pushes made meanwhile would be cut off.
 */
function fakeWindow({ async = false } = {}) {
  let listener: (() => void) | null = null
  const stack: unknown[] = ['root']
  const pending: number[] = []
  const land = (n: number) => {
    for (let i = 0; i < -n && stack.length > 1; i++) stack.pop()
    listener?.()
  }
  const win = {
    history: {
      pushState: (s: unknown) => void stack.push(s),
      go: (n: number) => {
        if (async) pending.push(n)
        else land(n)
      },
    },
    flush: () => {
      while (pending.length) land(pending.shift()!)
    },
    addEventListener: (_: 'popstate', fn: () => void) => {
      listener = fn
    },
    removeEventListener: () => {
      listener = null
    },
    /** Simulates the user pressing the Android back button. */
    back: () => {
      if (stack.length > 1) {
        stack.pop()
        listener?.()
      }
    },
    stack,
  }
  return win
}

const reset = () =>
  useUI.getState().set({
    selection: null,
    drawerHour: null,
    drawerDetailId: null,
    drawerMealId: null,
    drawerEditor: null,
    drawerPicking: false,
    sheet: null,
    editEntryId: null,
    editWeighIn: null,
    editNutritionDay: null,
    detail: null,
    prevDetail: null,
    morePage: null,
    overlays: [],
    view: 'foodlog',
  })

describe('back button', () => {
  it('counts layers', () => {
    const closedDrawer = { drawerDetailId: 'stale', drawerMealId: null, drawerEditor: null, drawerPicking: false }
    expect(
      countLayers({
        ...closedDrawer,
        drawerHour: null,
        sheet: null,
        editEntryId: null,
        editWeighIn: null,
        editNutritionDay: null,
        selection: null,
        detail: null,
        prevDetail: null,
        morePage: null,
      }),
    ).toBe(0)
    expect(
      countLayers({
        drawerDetailId: null,
        drawerMealId: null,
        drawerEditor: null,
        drawerPicking: false,
        drawerHour: 8,
        sheet: 'weight',
        editEntryId: null,
        editWeighIn: null,
        editNutritionDay: null,
        selection: [],
        detail: 'nutrition',
        prevDetail: 'expenditure',
        morePage: null,
      }),
    ).toBe(5)
  })

  it('back closes the topmost layer, step by step', () => {
    reset()
    const win = fakeWindow()
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()

    ui().openDetail('expenditure')
    ui().openDetail('nutrition') // Verbrauch → Ernährungsdaten
    ui().set({ editNutritionDay: '2026-11-01' })
    expect(win.stack).toHaveLength(4)

    win.back()
    expect(ui().editNutritionDay).toBeNull()
    expect(ui().detail).toBe('nutrition')
    win.back()
    expect(ui().detail).toBe('expenditure')
    win.back()
    expect(ui().detail).toBeNull()
    expect(win.stack).toHaveLength(1)
    win.back() // nothing open → no state change (browser would leave the app)
    expect(countLayers(ui())).toBe(0)
    dispose()
  })

  it('closing in the UI pops the history entry without closing anything else', () => {
    reset()
    const win = fakeWindow()
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    ui().openDetail('weight')
    ui().openSheet('weight')
    expect(win.stack).toHaveLength(3)
    ui().openSheet(null) // user taps ✕
    expect(win.stack).toHaveLength(2)
    expect(ui().detail).toBe('weight') // the page below stays open
    dispose()
  })

  it('inside the food drawer, back steps through picker → editor → food page → drawer', () => {
    reset()
    const win = fakeWindow()
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    ui().openDrawer(9)
    ui().set({ drawerDetailId: 'recipe-1' })
    // "Edit" on the recipe page replaces the page with the editor (same depth), then the picker opens.
    ui().set({ drawerDetailId: null, drawerEditor: { kind: 'recipe', foodId: 'recipe-1' } })
    ui().set({ drawerPicking: true })
    expect(win.stack).toHaveLength(4)

    win.back()
    expect(ui().drawerPicking).toBe(false)
    expect(ui().drawerEditor).not.toBeNull()
    win.back() // leaving the editor returns to the edited recipe's page
    expect(ui().drawerEditor).toBeNull()
    expect(ui().drawerDetailId).toBe('recipe-1')
    expect(win.stack).toHaveLength(3)
    win.back()
    expect(ui().drawerDetailId).toBeNull()
    expect(ui().drawerHour).toBe(9)
    win.back()
    expect(ui().drawerHour).toBeNull()
    expect(win.stack).toHaveLength(1)
    dispose()
  })

  it('opening the drawer on "new recipe" starts in the editor; closing resets the pages but keeps the plate', () => {
    reset()
    const ui = () => useUI.getState()
    ui().set({ plate: [] })
    ui().openDrawer(12, 'newRecipe')
    expect(ui().drawerEditor).toEqual({ kind: 'recipe' })
    ui().set({
      drawerPicking: true,
      plate: [{ key: 'k', food: { id: 'f', name: 'F', logCount: 0, lastLogged: '2026-11-05' }, amount: '1', portion: { label: 'g', grams: 1 } }],
    })
    ui().closeDrawer()
    expect(ui()).toMatchObject({ drawerHour: null, drawerEditor: null, drawerPicking: false, drawerDetailId: null })
    expect(ui().plate).toHaveLength(1)
    ui().openDrawer(13)
    expect(ui().drawerEditor).toBeNull()
  })

  it('multi-select is a layer: back leaves selection mode, changing the day ends it', () => {
    reset()
    const win = fakeWindow()
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    ui().toggleSelected('a')
    ui().toggleSelected('b')
    ui().toggleSelected('a')
    expect(ui().selection).toEqual(['b'])
    expect(win.stack).toHaveLength(2)
    win.back()
    expect(ui().selection).toBeNull()
    ui().toggleSelected('c')
    ui().selectDate('2026-11-01')
    expect(ui().selection).toBeNull()
    expect(win.stack).toHaveLength(1)
    dispose()
  })

  it('closing several layers at once fires one popstate and the next back still works', () => {
    reset()
    const win = fakeWindow()
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    ui().openDetail('weight')
    ui().openDrawer(9)
    ui().set({ drawerDetailId: 'f1' })
    expect(win.stack).toHaveLength(4)
    ui().closeDrawer() // two layers in one go
    expect(win.stack).toHaveLength(2)
    win.back() // must close the detail page, not be swallowed
    expect(ui().detail).toBeNull()
    expect(win.stack).toHaveLength(1)
    dispose()
  })

  it('close then open before history.go has landed keeps history and layers in step', () => {
    reset()
    const win = fakeWindow({ async: true })
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    ui().openSheet('weight')
    expect(win.stack).toHaveLength(2)
    ui().openSheet(null)
    ui().openSheet('day') // opened before the pop of the old sheet arrived
    win.flush()
    expect(win.stack).toHaveLength(2)
    win.back()
    expect(ui().sheet).toBeNull()
    expect(win.stack).toHaveLength(1)
    dispose()
  })

  it('a tab other than the food log is a layer: back returns to the food log first', () => {
    reset()
    const win = fakeWindow()
    const bb = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    ui().setView('dashboard')
    ui().openDetail('weight')
    expect(win.stack).toHaveLength(3)
    expect(bb.back()).toBe(true)
    expect(ui().detail).toBeNull()
    expect(bb.back()).toBe(true)
    expect(ui().view).toBe('foodlog')
    expect(bb.back()).toBe(false) // nothing left: the app goes to the background
    expect(win.stack).toHaveLength(1)
    bb.dispose()
  })

  it('component overlays close first, via their own callback', () => {
    reset()
    const win = fakeWindow()
    const { dispose } = installBackButton(useUI, win)
    const ui = () => useUI.getState()
    let numpadOpen = true
    ui().openDrawer(9)
    registerOverlay(useUI, 'numpad', () => {
      numpadOpen = false
    })
    expect(win.stack).toHaveLength(3)
    win.back()
    expect(numpadOpen).toBe(false)
    expect(ui().drawerHour).toBe(9)
    expect(ui().overlays).toEqual([])
    unregisterOverlay(useUI, 'numpad') // the component's cleanup: no-op now
    expect(win.stack).toHaveLength(2)
    win.back()
    expect(ui().drawerHour).toBeNull()
    dispose()
  })
})
