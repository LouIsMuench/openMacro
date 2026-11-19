import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay } from '../lib/appState'
import { selectDerived } from './selectors'
import type { StoreState } from './useStore'

const state = (
  data = initFromOnboarding(
    createEmptyData(),
    {
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'moderate',
      goalRatePctPerWeek: -0.5,
      date: '2026-11-01',
    },
    1,
  ),
) => data as unknown as StoreState

describe('shared derived series', () => {
  it('computes series, targets and basis once per data change', () => {
    const s = state()
    const a = selectDerived(s, '2026-11-05')
    expect(a.series.grid).toHaveLength(5)
    expect(a.basis).toEqual({ tdee: a.series.baseTdee.at(-1), trendWeight: 80 })
    expect(a.targets!.kcal).toBeLessThan(a.basis!.tdee) // cut

    // Same inputs (e.g. an unrelated store update) → the very same object, so components don't re-render.
    expect(selectDerived({ ...s, foods: [] } as StoreState, '2026-11-05')).toBe(a)

    // New day data, new settings or a new day → recomputed.
    const withWeight = state(upsertDay(s, '2026-11-05', { scaleWeight: 79 }))
    const b = selectDerived(withWeight, '2026-11-05')
    expect(b).not.toBe(a)
    expect(b.basis!.trendWeight).toBeLessThan(80)
    expect(selectDerived(withWeight, '2026-11-06').series.grid).toHaveLength(6)
  })

  it('ignores settings the derivation does not read', () => {
    const s = state()
    const a = selectDerived(s, '2026-11-05')
    const ui = { ...s, settings: { ...s.settings, showAllHours: true, lastBackupAt: 123, theme: 'light' } } as StoreState
    expect(selectDerived(ui, '2026-11-05')).toBe(a)
    const faster = { ...s, settings: { ...s.settings, goalRatePctPerWeek: -1 } } as StoreState
    expect(selectDerived(faster, '2026-11-05')).not.toBe(a)
  })
})
