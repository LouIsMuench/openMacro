import { describe, expect, it } from 'vitest'
import { createEmptyData, type DerivedSeries, deriveSeries, initFromDataset } from './appState'
import { addDays } from './dates'
import type { DayLog, ImportedDataset } from './types'

/**
 * Golden test: trend weight and expenditure through the app's only path (initFromDataset → deriveSeries) on a
 * synthetic, deterministic 400-day history, pinned to the numbers of today's code in `__fixtures__/engine.golden.json`.
 * Runs in CI (no private seed needed). After an intended engine change: `npx vitest run engine.golden -u` and
 * explain the diff in the commit.
 */

const START = '2025-01-06'
const DAYS = 400
const END = addDays(START, DAYS - 1)

/** mulberry32: small seeded PRNG, so the history is the same on every run. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PAUSE = [250, 280] // logging and weighing hiatus (30 days)
const NO_WEIGH_WEEK = [120, 129] // 9 days of logging without a weigh-in

function syntheticHistory(): ImportedDataset {
  const r = rng(20250106)
  const days: DayLog[] = []
  for (let i = 0; i < DAYS; i++) {
    const date = addDays(START, i)
    const inPause = i >= PAUSE[0] && i < PAUSE[1]
    // Cut (−0.03 kg/day), then maintenance, then a slow gain after the pause.
    const truth = i < 180 ? 92 - 0.03 * i : i < PAUSE[1] ? 92 - 0.03 * 180 : 92 - 0.03 * 180 + 0.01 * (i - PAUSE[1])
    const weighs = !inPause && !(i >= NO_WEIGH_WEEK[0] && i < NO_WEIGH_WEEK[1]) && (i === 0 || r() > 0.25)
    const scaleWeight = weighs ? Math.round((truth + (r() - 0.5) * 0.8) * 10) / 10 : null

    const intake = i < 180 ? 2150 : i < PAUSE[1] ? 2600 : 2800
    let calories: number | null = null
    let isPartial = false
    const roll = r()
    if (!inPause && roll > 0.12) {
      if (roll > 0.96) {
        calories = Math.round(300 + r() * 450) // partial day below 800 kcal
        isPartial = true
      } else calories = Math.round(intake + (r() - 0.5) * 700)
    }

    // Steps around 9000 (above the 7815 baseline), with sensor dropouts (< 1000 or 0) and unrecorded days.
    const s = r()
    const steps = s < 0.05 ? 0 : s < 0.1 ? Math.round(r() * 900) : s < 0.15 ? null : Math.round(5000 + r() * 8000)

    days.push({
      date,
      scaleWeight,
      steps,
      calories,
      protein: calories && Math.round(calories / 16),
      carbs: calories && Math.round(calories / 9),
      fat: calories && Math.round(calories / 36),
      isPartial,
      // One partial day the user marked complete (counts), one full day marked incomplete (does not).
      ...(i === 60 ? { calories: 700, isPartial: true, markedComplete: true } : {}),
      ...(i === 61 ? { calories: 2200, isPartial: false, markedIncomplete: true } : {}),
      ...(i === 0 ? { mfExpenditure: 2350, mfTrendWeight: 92.2 } : {}),
    })
  }
  return {
    version: 1,
    meta: { sources: ['synthetic'], cutoffDate: null, startDate: START, endDate: END, dayCount: DAYS, foodLogCount: 0, foodCount: 0 },
    days,
    foodLogs: [],
    foods: [],
  }
}

/** One line per day: date, trend weight, baseTdee, stepInformedTdee, updated. */
function serialize(cases: Record<string, DerivedSeries>): string {
  const body = Object.entries(cases).map(([name, s]) => {
    const rows = s.grid.map((d, i) =>
      JSON.stringify({ date: d.date, trendWeight: s.trendWeight[i], baseTdee: s.baseTdee[i], stepInformedTdee: s.stepInformedTdee[i], updated: s.updated[i] }),
    )
    return `  ${JSON.stringify(name)}: [\n    ${rows.join(',\n    ')}\n  ]`
  })
  return `{\n${body.join(',\n')}\n}\n`
}

describe('engine golden (initFromDataset → deriveSeries)', () => {
  const data = initFromDataset(createEmptyData(), syntheticHistory(), 'file-import', 0)
  // Five days past the last entry: covers the forward-filled tail.
  const end = addDays(END, 5)
  const defaults = deriveSeries(data, end)
  const tuned = deriveSeries({ ...data, settings: { ...data.settings, algorithm: { rho: 7500, windowK: 21 } } }, end)

  it('exercises the paths it is meant to pin', () => {
    expect(defaults.grid).toHaveLength(DAYS + 5)
    const held = defaults.updated.filter((u) => !u).length
    expect(held).toBeGreaterThan(40) // warm-up, week without weigh-in, pause
    expect(defaults.updated.slice(PAUSE[0] + 7, PAUSE[1]).some(Boolean)).toBe(false)
    expect(defaults.updated.slice(NO_WEIGH_WEEK[0] + 7, NO_WEIGH_WEEK[1]).some(Boolean)).toBe(false)
    // Unclamped updates (< 10 kcal) in the betaInit phase, so betaInit is pinned and not hidden by the limiter.
    const steps = defaults.baseTdee.slice(1, 35).map((b, i) => Math.abs(b - defaults.baseTdee[i]))
    expect(steps.some((s) => s > 0 && s < 10)).toBe(true)
    expect(tuned.baseTdee).not.toEqual(defaults.baseTdee)
  })

  it('matches the snapshot of today’s numbers', async () => {
    await expect(serialize({ default: defaults, 'rho7500-windowK21': tuned })).toMatchFileSnapshot('./__fixtures__/engine.golden.json')
  })
})
