import { describe, expect, it } from 'vitest'
import { hasNutrition, MAX_PARSE_ITEMS, validateLabel, validateParse, validatePing, validateSuggestions } from './validate'

describe('validateParse (F1)', () => {
  it('accepts a valid answer', () => {
    const r = validateParse({ hourHint: 8, items: [{ name: ' Eier ', quantity: 2, unit: 'piece', alternatives: [] }] })
    expect(r).toEqual({ ok: true, value: { hourHint: 8, items: [{ name: 'Eier', quantity: 2, unit: 'piece', alternatives: [] }] } })
  })
  it('rejects a missing items list and wrong top-level types', () => {
    expect(validateParse({ hourHint: null }).ok).toBe(false)
    expect(validateParse('2 eggs').ok).toBe(false)
    expect(validateParse({ items: 'eggs' }).ok).toBe(false)
  })
  it('drops extra fields, unknown units, bad amounts and nameless items', () => {
    const r = validateParse({
      hourHint: 25,
      extra: true,
      items: [
        { name: 'Brot', quantity: -1, unit: 'loaf', alternatives: ['Vollkornbrot', 'Toast', 'brot', 7, 'Roggen', 'Dinkel', 'Weißbrot'], x: 1 },
        { name: '', quantity: 1, unit: 'g', alternatives: [] },
        { name: 5 },
      ],
    })
    expect(r).toEqual({
      ok: true,
      value: { hourHint: null, items: [{ name: 'Brot', quantity: null, unit: null, alternatives: ['Vollkornbrot', 'Toast', 'Roggen', 'Dinkel'] }] },
    })
  })
  it('cuts long lists and long texts', () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ name: `${'x'.repeat(100)}${i}`, quantity: 1, unit: 'g', alternatives: [] }))
    const r = validateParse({ hourHint: null, items })
    if (!r.ok) throw new Error(r.reason)
    expect(r.value.items).toHaveLength(MAX_PARSE_ITEMS)
    expect(r.value.items[0].name).toHaveLength(80)
  })
})

describe('validateLabel (F2)', () => {
  const label = {
    name: 'Skyr',
    brand: null,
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
    uncertain: ['fat'],
  }
  it('accepts a valid answer', () => {
    const r = validateLabel(label)
    expect(r.ok && r.value).toMatchObject({ name: 'Skyr', kcal: 63, protein: 11, servingSize: { amount: 150, unit: 'g' }, uncertain: ['fat'] })
  })
  it('turns kJ into kcal when kcal is missing; per 100 ml stays as the basis', () => {
    const r = validateLabel({ ...label, kcal: null, kj: 1000, basis: 'per100ml' })
    expect(r.ok && r.value.kcal).toBe(239)
    expect(r.ok && r.value.basis).toBe('per100ml')
  })
  it('rejects an answer without any nutrition field and wrong types', () => {
    expect(validateLabel({ name: 'x' }).ok).toBe(false)
    expect(validateLabel([label]).ok).toBe(false)
  })
  it('drops extra fields, wrong value types, unknown uncertain names and bad serving sizes', () => {
    const r = validateLabel({ ...label, protein: '11', extra: 1, uncertain: ['fat', 'colour', 'fat'], servingSize: { amount: 0, unit: 'g' } })
    if (!r.ok) throw new Error(r.reason)
    expect(r.value.protein).toBeNull()
    expect(r.value).not.toHaveProperty('extra')
    expect(r.value.uncertain).toEqual(['fat'])
    expect(r.value.servingSize).toBeNull()
  })
  it('knows when no nutrition table was read', () => {
    const r = validateLabel({ ...label, kcal: null, kj: null, protein: null, carbs: null, fat: null })
    expect(r.ok && hasNutrition(r.value)).toBe(false)
  })
})

describe('validateSuggestions (F3)', () => {
  const ids = new Set(['oats', 'milk', 'toast'])
  it('accepts a valid answer', () => {
    const r = validateSuggestions({ suggestions: [{ title: 'Porridge', reason: 'Fits the rest.', parts: [{ id: 'oats', grams: 60.4 }] }] }, ids)
    expect(r).toEqual({ ok: true, value: { suggestions: [{ title: 'Porridge', reason: 'Fits the rest.', parts: [{ id: 'oats', grams: 60 }] }] } })
  })
  it('rejects a missing list', () => {
    expect(validateSuggestions({ ideas: [] }, ids).ok).toBe(false)
    expect(validateSuggestions(null, ids).ok).toBe(false)
  })
  it('removes foreign ids and impossible amounts; drops suggestions with nothing left; cuts lists', () => {
    const r = validateSuggestions(
      {
        extra: 1,
        suggestions: [
          { title: 'A', reason: 'r', parts: [{ id: 'pizza', grams: 100 }] },
          {
            title: 'B',
            reason: 'x'.repeat(200),
            parts: [
              { id: 'toast', grams: 75 },
              { id: 'milk', grams: 0 },
              { id: 'oats', grams: 2500 },
              { id: 'milk', grams: '200' },
            ],
          },
          ...Array.from({ length: 5 }, (_, i) => ({ title: `C${i}`, reason: '', parts: Array.from({ length: 8 }, () => ({ id: 'oats', grams: 10 })) })),
        ],
      },
      ids,
    )
    if (!r.ok) throw new Error(r.reason)
    expect(r.value.suggestions.map((s) => s.title)).toEqual(['B', 'C0', 'C1'])
    expect(r.value.suggestions[0].parts).toEqual([{ id: 'toast', grams: 75 }])
    expect(r.value.suggestions[0].reason).toHaveLength(140)
    expect(r.value.suggestions[1].parts).toHaveLength(5)
  })
})

describe('validatePing', () => {
  it('needs a boolean', () => {
    expect(validatePing({ ok: true })).toEqual({ ok: true, value: { ok: true } })
    expect(validatePing({ ok: 'yes' }).ok).toBe(false)
  })
})
