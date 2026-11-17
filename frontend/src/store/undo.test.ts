import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { entryFromFood } from '../lib/foodLog'
import { undoable, undoableLog } from './undo'
import { useStore } from './useStore'
import { useUI } from './useUI'

describe('undoable actions', () => {
  it('applies the action at once and restores the data from the toast', () => {
    const store = useStore.getState()
    store.completeOnboarding({ sex: 'female', ageYears: 30, heightCm: 165, weightKg: 60, activity: 'light', goalRatePctPerWeek: 0, date: '2026-11-01' })
    useStore.getState().setWeighIn('2026-11-02', 59.6)

    undoable('Weigh-in deleted', () => useStore.getState().setWeighIn('2026-11-02', null))
    expect(useStore.getState().days['2026-11-02'].scaleWeight).toBeNull()
    const toast = useUI.getState().toast!
    expect(toast.text).toBe('Weigh-in deleted')
    expect(toast.action!.label).toBe('Undo')

    toast.action!.run()
    expect(useStore.getState().days['2026-11-02'].scaleWeight).toBe(59.6)
  })

  const food = { id: 'oats', name: 'Oats', logCount: 0, lastLogged: '2026-11-02', per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 } }
  /** Each undoableLog test starts from an empty store with one entry 'old' (independent of test order). */
  const startWithOneEntry = () => {
    useStore.getState().reset()
    useUI.getState().set({ justLogged: null, toast: null })
    useStore.getState().addFoodLogs([entryFromFood(food, 100, '2026-11-02', '08:00', 'old')])
  }

  it('undoableLog marks the new entries for the timeline; undo clears the mark and calls onUndo', () => {
    startWithOneEntry()
    const onUndo = vi.fn()

    undoableLog(
      'Logged',
      12,
      () => useStore.getState().addFoodLogs([entryFromFood(food, 50, '2026-11-02', '12:00', 'new1'), entryFromFood(food, 50, '2026-11-02', '12:00', 'new2')]),
      undefined,
      onUndo,
    )
    expect(useUI.getState().justLogged).toMatchObject({ ids: ['new1', 'new2'], hour: 12 })
    expect(useStore.getState().days['2026-11-02'].calories).toBe(760)
    const toast = useUI.getState().toast!
    expect(toast.text).toBe('Logged')
    expect(toast.action!.label).toBe('Undo')

    toast.action!.run()
    expect(useUI.getState().justLogged).toBeNull()
    expect(useStore.getState().foodLogs.map((e) => e.id)).toEqual(['old'])
    expect(useStore.getState().days['2026-11-02'].calories).toBe(380)
    expect(onUndo).toHaveBeenCalledOnce()
  })

  it('undoableLog takes the given ids for moved entries (their ids do not change)', () => {
    startWithOneEntry()
    undoableLog('Moved', 9, () => useStore.getState().moveFoodLogs(['old'], '2026-11-03', '09:00'), ['old'])
    expect(useUI.getState().justLogged).toMatchObject({ ids: ['old'], hour: 9 })
    expect(useStore.getState().foodLogs[0].date).toBe('2026-11-03')
    useUI.getState().toast!.action!.run()
    expect(useStore.getState().foodLogs[0].date).toBe('2026-11-02')
  })
})
