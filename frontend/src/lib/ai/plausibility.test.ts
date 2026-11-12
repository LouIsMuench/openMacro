import { describe, expect, it } from 'vitest'
import { checkLabel } from './plausibility'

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
