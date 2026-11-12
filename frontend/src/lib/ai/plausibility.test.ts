import { describe, expect, it } from 'vitest'
import { checkLabel, plausibleEstimate } from './plausibility'

const base = { kcal: 63, kj: 266, protein: 11, carbs: 4, sugar: 4, fat: 0.2, saturatedFat: 0.1, fiber: null, salt: 0.1 }

describe('checkLabel', () => {
  it('a plausible label has no hints', () => {
    expect(checkLabel(base)).toEqual([])
  })
  it('energy more than 15 % away from 4·P + 4·C + 9·F', () => {
    expect(checkLabel({ ...base, kcal: 120 })).toEqual([{ kind: 'energy', fields: ['kcal', 'protein', 'carbs', 'fat'], label: 120, macros: 62 }])
    expect(checkLabel({ ...base, kcal: 70 })).toEqual([]) // within 15 %
  })
  it('a value above 100 g per 100 g', () => {
    expect(checkLabel({ ...base, kcal: 500, carbs: 120, sugar: 4 }).map((h) => h.kind)).toContain('over100')
    expect(checkLabel({ ...base, kcal: 500, carbs: 120 }).find((h) => h.kind === 'over100')?.fields).toEqual(['carbs'])
  })
  it('protein + carbs + fat above 100 g', () => {
    const hints = checkLabel({ ...base, kcal: 780, protein: 60, carbs: 0, fat: 60 })
    expect(hints).toEqual([{ kind: 'sum', fields: ['protein', 'carbs', 'fat'] }])
  })
  it('more than 900 kcal per 100 g', () => {
    expect(checkLabel({ ...base, kcal: 950, protein: 0, carbs: 0, fat: 100 }).map((h) => h.kind)).toEqual(['kcal900'])
  })
  it('negative values', () => {
    expect(checkLabel({ ...base, salt: -1 })[0]).toEqual({ kind: 'negative', fields: ['salt'] })
  })
})

describe('plausibleEstimate', () => {
  it('accepts a food whose energy matches its macros', () => {
    expect(plausibleEstimate({ kcal: 89, protein: 1.1, fat: 0.3, carbs: 20 })).toBe(true)
    expect(plausibleEstimate({ kcal: 0, protein: 0, fat: 0, carbs: 0 })).toBe(true)
  })
  it('rejects negative, non-finite, over 100 g, over 900 kcal and mismatching energy', () => {
    expect(plausibleEstimate({ kcal: 50, protein: -1, fat: 0, carbs: 10 })).toBe(false)
    expect(plausibleEstimate({ kcal: Number.NaN, protein: 1, fat: 0, carbs: 10 })).toBe(false)
    expect(plausibleEstimate({ kcal: 500, protein: 60, fat: 30, carbs: 30 })).toBe(false)
    expect(plausibleEstimate({ kcal: 950, protein: 0, fat: 100, carbs: 0 })).toBe(false)
    expect(plausibleEstimate({ kcal: 300, protein: 5, fat: 5, carbs: 10 })).toBe(false)
    expect(plausibleEstimate({ kcal: 0, protein: 10, fat: 0, carbs: 0 })).toBe(false)
  })
})
