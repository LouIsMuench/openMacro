import { describe, expect, it } from 'vitest'
import { labelFlagFields, labelValues } from './label'
import type { LabelResult } from './schemas'

const label = (over: Partial<LabelResult> = {}): LabelResult => ({
  name: 'Skyr Natur',
  brand: 'Hof',
  basis: 'per100g',
  kcal: 63,
  kj: 266,
  protein: 11,
  carbs: 4,
  sugar: 4,
  fat: 0.2,
  saturatedFat: 0.1,
  fiber: null,
  salt: 0.1,
  servingSize: { amount: 150, unit: 'g' },
  uncertain: [],
  ...over,
})

describe('labelValues', () => {
  it('maps a label to the editor numbers', () => {
    expect(labelValues(label(), '4000000000041')).toEqual({
      name: 'Skyr Natur',
      brand: 'Hof',
      barcode: '4000000000041',
      per100g: { calories: 63, protein: 11, carbs: 4, fat: 0.2 },
      portions: [{ label: 'serving', grams: 150 }],
      liquid: false,
      micros100g: { 'Sugars (g)': 4, 'Saturated Fat (g)': 0.1, 'Sodium (mg)': 40 },
    })
  })

  it('salt → sodium: × 400, rounded to whole mg (not the Open Food Facts rounding)', () => {
    expect(labelValues(label({ salt: 1.23 })).micros100g?.['Sodium (mg)']).toBe(492)
    expect(labelValues(label({ salt: 0.0037 })).micros100g?.['Sodium (mg)']).toBe(1)
    expect(labelValues(label({ salt: 0 })).micros100g?.['Sodium (mg)']).toBe(0)
  })

  it('fiber only when read; no micros, no serving, null name; per 100 ml is liquid', () => {
    const v = labelValues(label({ fiber: 3, sugar: null, saturatedFat: null, salt: null, servingSize: null, name: null, brand: null, basis: 'per100ml' }))
    expect(v.per100g).toEqual({ calories: 63, protein: 11, carbs: 4, fat: 0.2, fiber: 3 })
    expect(v.micros100g).toBeUndefined()
    expect(v.portions).toEqual([])
    expect(v.name).toBeUndefined()
    expect(v.brand).toBeUndefined()
    expect(v.barcode).toBeUndefined()
    expect(v.liquid).toBe(true)
  })

  it('null numbers stay null', () => {
    expect(labelValues(label({ kcal: null, protein: null })).per100g).toMatchObject({ calories: null, protein: null })
  })
})

describe('labelFlagFields', () => {
  it('unsure fields and hint fields map to editor fields, once each, fields without an editor field dropped', () => {
    const fields = labelFlagFields(label({ uncertain: ['kj', 'servingSize', 'sugar', 'name'] }), [
      { kind: 'sum', fields: ['protein', 'carbs', 'fat'] },
      { kind: 'energy', fields: ['kcal'], label: 63, macros: 70 },
    ])
    expect(fields).toEqual(['kcal', 'units', 'name', 'protein', 'carbs', 'fat'])
  })

  it('nothing unsure, no hints: no flags', () => {
    expect(labelFlagFields(label(), [])).toEqual([])
  })
})
