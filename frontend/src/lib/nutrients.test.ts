import { describe, expect, it } from 'vitest'
import { quickAddEntry } from './foodLog'
import { entryNutrient, netCarbs, NUTRIENTS, nutrientByKey, hasKnownMinimum, nutrientGaps, nutrientTarget, sumNutrient } from './nutrients'
import { hasSeed, loadSeed } from './testing/seed'
import type { FoodLogEntry } from './types'

const e = (kcal: number, extra: Partial<FoodLogEntry> = {}): FoodLogEntry => ({
  ...quickAddEntry({ calories: kcal }, '2026-11-04', '12:00', String(Math.random())),
  ...extra,
})

describe('nutrient sums', () => {
  it('sums core and micro nutrients with calorie coverage', () => {
    const entries = [e(600, { fiber: 8, micros: { 'Sodium (mg)': 900 } }), e(300, { fiber: 4 }), e(100, { micros: { 'Sodium (mg)': 150.5 } })]
    expect(sumNutrient(entries, 'fiber')).toEqual({ amount: 12, coverage: 0.9 })
    expect(sumNutrient(entries, 'Sodium (mg)')).toEqual({ amount: 1050.5, coverage: 0.7 })
    expect(sumNutrient([], 'fiber')).toEqual({ amount: 0, coverage: 0 })
  })
})

describe('entryNutrient', () => {
  it('fiber and alcohol come from the entry fields', () => {
    expect(entryNutrient(e(500, { fiber: 6, alcohol: 14 }), 'fiber')).toBe(6)
    expect(entryNutrient(e(500, { fiber: 6, alcohol: 14 }), 'alcohol')).toBe(14)
    expect(entryNutrient(e(500), 'fiber')).toBeNull()
    expect(entryNutrient(e(500, { fiber: null }), 'fiber')).toBeNull()
    // A "fiber" key in the micros is not read.
    expect(entryNutrient(e(500, { micros: { fiber: 5 } }), 'fiber')).toBeNull()
  })

  it('everything else comes from the micros; 0 counts, a missing key is null', () => {
    const x = e(500, { micros: { 'Sodium (mg)': 900, 'Iron (mg)': 0 } })
    expect(entryNutrient(x, 'Sodium (mg)')).toBe(900)
    expect(entryNutrient(x, 'Iron (mg)')).toBe(0)
    expect(entryNutrient(x, 'Calcium (mg)')).toBeNull()
    // Core macros are not resolved here (callers read them from the entry).
    expect(entryNutrient(x, 'calories')).toBeNull()
  })
})

describe('reference values', () => {
  const ctx = { kcal: 2500, sex: 'male' as const, weightKg: 80 }
  it('resolves fixed, per-1000-kcal, energy-share and per-kg targets', () => {
    expect(nutrientTarget(nutrientByKey('fiber')!, ctx)).toEqual({ kind: 'min', value: 35 })
    expect(nutrientTarget(nutrientByKey('Saturated Fat (g)')!, ctx)).toEqual({ kind: 'max', value: 27.8 })
    expect(nutrientTarget(nutrientByKey('Sugars Added (g)')!, ctx)).toEqual({ kind: 'max', value: 62.5 })
    expect(nutrientTarget(nutrientByKey('Iron (mg)')!, ctx)).toEqual({ kind: 'min', value: 8 })
    expect(nutrientTarget(nutrientByKey('Iron (mg)')!, { ...ctx, sex: 'female' })).toEqual({ kind: 'min', value: 18 })
    expect(nutrientTarget(nutrientByKey('Leucine (g)')!, ctx)).toEqual({ kind: 'min', value: 3.1 }) // 39 mg/kg × 80 kg
    expect(nutrientTarget(nutrientByKey('Leucine (g)')!, { ...ctx, weightKg: null })).toBeNull()
    expect(nutrientTarget(nutrientByKey('Sugars (g)')!, ctx)).toBeNull()
  })

  it('has unique keys', () => {
    expect(new Set(NUTRIENTS.map((n) => n.key)).size).toBe(NUTRIENTS.length)
  })
})

describe.skipIf(!hasSeed)('coverage of the real export', () => {
  it('every exported nutrient column is known', () => {
    const cols = new Set(loadSeed().foodLogs.flatMap((l) => Object.keys(l.micros)))
    const unknown = [...cols].filter((c) => !nutrientByKey(c))
    expect(unknown).toEqual([])
  })
})

describe('netCarbs', () => {
  it('subtracts fiber, rounds to one decimal and is null without carbs', () => {
    expect(netCarbs({ carbs: 30.27, fiber: 4.1 })).toBe(26.2)
    expect(netCarbs({ carbs: 12, fiber: null })).toBe(12)
    expect(netCarbs({ carbs: null, fiber: 3 })).toBeNull()
    expect(netCarbs({})).toBeNull()
  })
})

describe('nutrientGaps', () => {
  const ctx = { kcal: 2000, sex: 'male' as const, weightKg: 80 }

  it('reports the minimum nutrients furthest below their reference, least first', () => {
    // Iron: 8 mg/day for men, so 7 days ask for 56 mg; 14 mg is a quarter. Vitamin C asks 90/day = 630.
    const entries = [e(2000, { micros: { 'Iron (mg)': 14, 'Vitamin C (mg)': 315 } })]
    const gaps = nutrientGaps(entries, ctx, { days: 7 })
    expect(gaps.map((g) => g.def.key)).toEqual(['Iron (mg)', 'Vitamin C (mg)'])
    expect(gaps[0].share).toBeCloseTo(0.25, 4)
    expect(gaps[0].target).toBe(56)
    expect(gaps[1].share).toBeCloseTo(0.5, 4)
  })

  it('leaves out reached values, maximum values and nutrients the foods barely report', () => {
    const reached = [e(1000, { micros: { 'Iron (mg)': 20 } })]
    expect(nutrientGaps(reached, ctx).map((g) => g.def.key)).toEqual([])
    // Sodium has a maximum, never a minimum: staying below it is no gap.
    expect(nutrientGaps([e(1000, { micros: { 'Sodium (mg)': 100 } })], ctx).map((g) => g.def.key)).toEqual([])
    // Only a fifth of the calories report iron: too little to call it short.
    const thin = [e(200, { micros: { 'Iron (mg)': 1 } }), e(800)]
    expect(nutrientGaps(thin, ctx).map((g) => g.def.key)).toEqual([])
    expect(nutrientGaps([], ctx)).toEqual([])
  })

  it('hasKnownMinimum tells "all reached" from "nothing known"', () => {
    expect(hasKnownMinimum([e(1000, { micros: { 'Iron (mg)': 20 } })], ctx)).toBe(true)
    expect(hasKnownMinimum([e(200, { micros: { 'Iron (mg)': 1 } }), e(800)], ctx)).toBe(false)
    expect(hasKnownMinimum([e(1000, { micros: { 'Sodium (mg)': 100 } })], ctx)).toBe(false)
  })

  it('keeps at most `limit` nutrients', () => {
    const entries = [e(2000, { micros: Object.fromEntries(NUTRIENTS.map((n) => [n.key, 0.01])) })]
    expect(nutrientGaps(entries, ctx, { limit: 3 })).toHaveLength(3)
  })
})
