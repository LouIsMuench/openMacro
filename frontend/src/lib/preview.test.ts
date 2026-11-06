import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay } from './appState'
import { previewTrend } from './preview'

describe('trend preview for the weight sheet', () => {
  it('matches the trend after saving the weigh-in', () => {
    let d = initFromOnboarding(
      createEmptyData(),
      { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 90, activity: 'light', goalRatePctPerWeek: -0.5, date: '2026-11-01' },
      1,
    )
    d = upsertDay(d, '2026-11-03', { scaleWeight: 89 })
    const p = previewTrend(d, '2026-11-06', 88, '2026-11-06')
    const saved = upsertDay(d, '2026-11-06', { scaleWeight: 88 })
    expect(p.after).toBe(previewTrend(saved, '2026-11-06', 88, '2026-11-06').before)
    expect(p.after!).toBeLessThan(p.before!)
  })
})
