import { describe, expect, it } from 'vitest'
import { computeExpenditure, DEFAULT_EXPENDITURE_PARAMS as P } from './expenditure'
import { hasValidCalories } from './cleaning'
import { computeTrendWeight } from './weightTrend'
import { hasSeed, loadSeed, mae } from './testing/seed'

const flat = <T>(n: number, v: T) => Array.from({ length: n }, () => v)

describe('computeExpenditure', () => {
  it('stays at the initial value at energy balance with baseline steps', () => {
    const r = computeExpenditure({
      trendWeight: flat(60, 80),
      calories: flat(60, 2500),
      steps: flat(60, P.baselineSteps),
      initialTdee: 2500,
    })
    expect(new Set(r.baseTdee)).toEqual(new Set([2500]))
    expect(r.stepInformedTdee.every((v) => v === 2500)).toBe(true)
  })

  it('freezes during a logging hiatus and before warm-up', () => {
    const calories = [...flat(20, 3000), ...flat(30, null)]
    const r = computeExpenditure({ trendWeight: flat(50, 80), calories, steps: flat(50, null), initialTdee: 2500 })
    expect(r.updated.slice(0, P.warmupDays).some(Boolean)).toBe(false)
    expect(r.updated[P.warmupDays]).toBe(true)
    // Logged days 0–19. From t = 24 the last 7 days hold < 3 logged days (weekly rule); from t = 29 the
    // 14-day window [t-13, t] also holds < 5 (minLoggedDays).
    expect(r.updated[23]).toBe(true)
    expect(r.updated.slice(24).some(Boolean)).toBe(false)
    expect(new Set(r.baseTdee.slice(23)).size).toBe(1)
  })

  it('needs 5 logged days in the 14-day window even when the weekly rule is met', () => {
    const n = 25
    const t = 20
    // Days 17–20 logged: 4 in the window, 4 in the last 7 days, weigh-ins every day.
    const four = Array.from({ length: n }, (_, i) => (i >= 17 && i <= t ? 3000 : null))
    const base = { trendWeight: flat(n, 80), steps: flat(n, null), weighIns: flat(n, true), initialTdee: 2500 }
    expect(computeExpenditure({ ...base, calories: four }).updated[t]).toBe(false)
    // One more logged day early in the window (day 10): 5 → update.
    const five = four.map((c, i) => (i === 10 ? 3000 : c))
    expect(computeExpenditure({ ...base, calories: five }).updated[t]).toBe(true)
  })

  it('subtracts the window’s step term on update days (steps above baseline, dropouts ignored)', () => {
    const n = 30
    // 5000 steps above baseline, every fifth day a dropout (< 1000) that must not pull the average down.
    const steps = Array.from({ length: n }, (_, i) => (i % 5 === 0 ? 400 : P.baselineSteps + 5000))
    const adj = P.stepGamma * 5000 // 160 kcal
    const r = computeExpenditure({ trendWeight: flat(n, 80), calories: flat(n, 2500), steps, weighIns: flat(n, true), initialTdee: 2500 - adj })
    expect(r.updated.slice(P.warmupDays).every(Boolean)).toBe(true)
    expect(r.raw[n - 1]).toBeCloseTo(2500 - adj, 6)
    // At equilibrium base stays put; today's steps add the adjustment back (dropout days use the baseline).
    expect(new Set(r.baseTdee)).toEqual(new Set([2340]))
    expect(r.stepInformedTdee[n - 1]).toBe(2500)
    expect(r.stepInformedTdee[25]).toBe(2340)
  })

  it('moves by betaInit up to 35 logged days and by betaSteady afterwards (unclamped)', () => {
    const n = 61
    // Gap of 100 kcal: betaInit·100 ≈ 5.8 < maxDailyStep, so no update is clamped.
    const r = computeExpenditure({ trendWeight: flat(n, 80), calories: flat(n, 2600), steps: flat(n, null), weighIns: flat(n, true), initialTdee: 2500 })
    // cumLogged = t + 1: updates t = 7…34 use betaInit (28 steps), t = 35…60 betaSteady (26 steps).
    const gap34 = 100 * (1 - P.betaInit) ** 28
    expect(r.baseTdee[P.warmupDays]).toBe(Math.round(2500 + P.betaInit * 100))
    expect(r.baseTdee[34]).toBe(Math.round(2600 - gap34))
    // Day 35 (36th logged day) is the first betaSteady step.
    expect(r.baseTdee[35]).toBe(Math.round(2600 - gap34 * (1 - P.betaSteady)))
    expect(r.baseTdee[35]).not.toBe(Math.round(2600 - gap34 * (1 - P.betaInit)))
    expect(r.baseTdee[60]).toBe(Math.round(2600 - gap34 * (1 - P.betaSteady) ** 26))
    // Staying on betaInit would have closed the gap much further.
    expect(r.baseTdee[60]).not.toBe(Math.round(2600 - gap34 * (1 - P.betaInit) ** 26))
  })

  it('holds without a weigh-in or with < 3 logged days in the last 7 days (weekly holding rule)', () => {
    const n = 30
    const base = { trendWeight: flat(n, 80), steps: flat(n, null), initialTdee: 2500 }
    // Weigh-ins only on days 0–9: day 15's window (9–15) still has one, from day 16 on → holding.
    const weighIns = Array.from({ length: n }, (_, i) => i < 10)
    const r = computeExpenditure({ ...base, calories: flat(n, 3000), weighIns })
    expect(r.updated[15]).toBe(true)
    expect(r.updated.slice(16).some(Boolean)).toBe(false)
    // Logging only every fourth day: at most 2 logged days per 7 → always holding.
    const sparse = Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 3000 : null))
    expect(computeExpenditure({ ...base, calories: sparse, weighIns: flat(n, true) }).updated.some(Boolean)).toBe(false)
  })

  it('rate-limits daily changes to ±maxDailyStep', () => {
    const r = computeExpenditure({ trendWeight: flat(40, 80), calories: flat(40, 5000), steps: flat(40, null), initialTdee: 2000 })
    // betaInit·(5000-2000) ≈ 174 kcal ≫ 10.2 → clamped every update day.
    expect(r.baseTdee[P.warmupDays] - r.baseTdee[P.warmupDays - 1]).toBe(10)
    // 2000 + 33 · 10.2 = 2336.6 (literal, so a changed maxDailyStep shows up here).
    expect(r.baseTdee[39]).toBe(2337)
  })

  it('subtracts the tissue-change term ρ·ΔTW', () => {
    // Losing 0.1 kg/day while eating 2000 → raw ≈ 2000 + 525 = 2525.
    const tw = Array.from({ length: 200 }, (_, i) => 90 - 0.1 * i)
    const r = computeExpenditure({ trendWeight: tw, calories: flat(200, 2000), steps: flat(200, null), initialTdee: 2525 })
    expect(Math.abs(r.baseTdee[199] - 2525)).toBeLessThanOrEqual(1)
  })

  it('step-informed TDEE adds γ·(steps − baseline) for today', () => {
    const steps = flat(10, P.baselineSteps + 5000)
    const r = computeExpenditure({ trendWeight: flat(10, 80), calories: flat(10, null), steps, initialTdee: 2500 })
    expect(r.stepInformedTdee[0]).toBe(Math.round(2500 + P.stepGamma * 5000))
  })
})

describe.skipIf(!hasSeed)('benchmark vs. reference values in an imported export (local_seed.json)', () => {
  it('baseTdee MAE < 16 kcal over 924 days', () => {
    const { days } = loadSeed()
    const trendWeight = computeTrendWeight(
      days.map((d) => d.scaleWeight),
      { initialTrend: days[0].mfTrendWeight },
    )
    const r = computeExpenditure({
      trendWeight,
      calories: days.map((d) => (hasValidCalories(d) ? d.calories : null)),
      steps: days.map((d) => d.steps),
      weighIns: days.map((d) => d.scaleWeight != null),
      initialTdee: days[0].mfExpenditure!,
    })
    const ref = days.map((d) => d.mfExpenditure)
    const base = mae(r.baseTdee, ref)
    const stepInformed = mae(r.stepInformedTdee, ref)
    // The imported reference "holds" on days where its exported expenditure did not change.
    const mfUpdated = ref.map((v, i) => i > 0 && v !== ref[i - 1])
    const agree = r.updated.slice(1).filter((u, i) => u === mfUpdated[i + 1]).length / (ref.length - 1)
    console.info(
      `[expenditure] baseTdee MAE = ${base.mae.toFixed(2)} kcal over ${base.n} days; ` +
        `update/holding agreement ${(agree * 100).toFixed(1)} % ` +
        `(step-informed vs. imported standard: ${stepInformed.mae.toFixed(2)} kcal, informational)`,
    )
    expect(base.n).toBe(924)
    expect(base.mae).toBeLessThan(16)
    expect(agree).toBeGreaterThan(0.92)
  })
})
