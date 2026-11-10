import { describe, expect, it } from 'vitest'
import { computeTrendWeight, interpolateWeights } from './weightTrend'
import { hasSeed, loadSeed, mae } from './testing/seed'

describe('interpolateWeights', () => {
  it('linearly interpolates gaps, forward-fills the tail and back-fills the head', () => {
    expect(interpolateWeights([null, 80, null, null, 83, null, null])).toEqual([80, 80, 81, 82, 83, 83, 83])
  })

  it('returns all-null without any weigh-in', () => {
    expect(interpolateWeights([null, null])).toEqual([null, null])
  })
})

describe('computeTrendWeight', () => {
  it('starts at the first interpolated weight and applies EWMA α=0.10', () => {
    const t = computeTrendWeight([80, 81, null, 83])
    expect(t[0]).toBe(80)
    expect(t[1]).toBe(80.1) // 0.1·81 + 0.9·80
    expect(t[2]).toBe(80.29) // wInterp=82 → 0.1·82 + 0.9·80.1
    expect(t[3]).toBe(80.56) // 0.1·83 + 0.9·80.29
  })

  it('carries unrounded state and only rounds output to 2 decimals', () => {
    const t = computeTrendWeight([80, 80.333, 80.333])
    expect(t[1]).toBe(80.03)
    expect(t[2]).toBe(80.06) // 80.06327 from unrounded 80.0333
  })

  it('continues an existing trend when initialTrend is given', () => {
    expect(computeTrendWeight([80, 80], { initialTrend: 81 })).toEqual([80.9, 80.81])
  })
})

describe.skipIf(!hasSeed)('benchmark vs. reference values in an imported export (local_seed.json)', () => {
  const seed = hasSeed ? loadSeed() : null!
  const weights = hasSeed ? seed.days.map((d) => d.scaleWeight) : []
  const ref = hasSeed ? seed.days.map((d) => d.mfTrendWeight) : []

  it('covers the full 924-day grid 2024-04-10 → 2026-10-20', () => {
    expect(seed.days).toHaveLength(924)
    expect(seed.days[0].date).toBe('2024-04-10')
    expect(seed.days.at(-1)!.date).toBe('2026-10-20')
  })

  it('MAE < 0.002 kg when continuing the exported trend at the cutoff date', () => {
    const ours = computeTrendWeight(weights, { initialTrend: ref[0] })
    const { mae: err, n } = mae(ours, ref)
    console.info(`[weightTrend] warm-start MAE = ${err.toFixed(5)} kg over ${n} days`)
    expect(n).toBe(924)
    expect(err).toBeLessThan(0.002)
  })

  it('cold start (trend[0] = scale[0]) stays within 0.003 kg', () => {
    // The imported trend on 2024-04-10 still carries the 2023 history (82.89 vs. scale 82.73);
    // that initial offset decays at 0.9^t and accounts for nearly all of the extra error.
    const { mae: err } = mae(computeTrendWeight(weights), ref)
    console.info(`[weightTrend] cold-start MAE = ${err.toFixed(5)} kg`)
    expect(err).toBeLessThan(0.003)
  })
})
