import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { undoable } from './undo'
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
})
