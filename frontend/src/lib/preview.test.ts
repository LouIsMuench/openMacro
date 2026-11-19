import { describe, expect, it } from 'vitest'
import { createEmptyData, deriveSeries, initFromOnboarding, upsertDay } from './appState'
import { previewTrend } from './preview'

describe('trend preview for the weight sheet', () => {
  it('matches the trend deriveSeries computes before and after saving the weigh-in', () => {
    let d = initFromOnboarding(
      createEmptyData(),
      { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 90, activity: 'light', goalRatePctPerWeek: -0.5, date: '2026-11-01' },
      1,
    )
    d = upsertDay(d, '2026-11-03', { scaleWeight: 89 })
    const p = previewTrend(d, '2026-11-06', 88, '2026-11-06')
    const saved = upsertDay(d, '2026-11-06', { scaleWeight: 88 })
    const trendOn = (data: typeof d) => deriveSeries(data, '2026-11-06').trendWeight.at(-1)
    expect(p.before).toBe(trendOn(d))
    expect(p.after).toBe(trendOn(saved))
    expect(p.after!).toBeLessThan(p.before!)
  })

  it('uses the imported start trend like deriveSeries and looks past the date up to `end`', () => {
    let d = initFromOnboarding(
      createEmptyData(),
      { sex: 'female', ageYears: 40, heightCm: 165, weightKg: 70, activity: 'moderate', goalRatePctPerWeek: 0, date: '2026-10-01' },
      1,
    )
    d = { ...d, initialTrendWeight: 71.5 }
    d = upsertDay(d, '2026-10-10', { scaleWeight: 69.4 })
    const saved = upsertDay(d, '2026-10-05', { scaleWeight: 69.8 })
    const p = previewTrend(d, '2026-10-05', 69.8, '2026-10-20')
    const series = deriveSeries(saved, '2026-10-20')
    const i = series.grid.findIndex((x) => x.date === '2026-10-05')
    expect(p.after).toBe(series.trendWeight[i])
    expect(p.before).toBe(deriveSeries(d, '2026-10-20').trendWeight[i])
    expect(p.after).not.toBe(p.before)
  })
})
