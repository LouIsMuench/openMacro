import { describe, expect, it } from 'vitest'
import { quickAddEntry } from './foodLog'
import { entryNutrient, netCarbs, NUTRIENTS, nutrientByKey, nutrientTarget, sumNutrient } from './nutrients'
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
