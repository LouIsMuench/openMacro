import { describe, expect, it } from 'vitest'
import type { FoodItem } from '../types'
import { findFoods, matchItem, resolveAmount } from './match'

const food = (id: string, name: string, logCount: number, extra: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name,
  logCount,
  lastLogged: '2026-11-01',
  per100g: { calories: 100, protein: 5, carbs: 10, fat: 3 },
  ...extra,
})

const foods = [
  food('egg', 'Eier', 30, { portions: [{ label: 'Stück', grams: 60 }], defaultServing: { label: 'Stück', qty: 2, grams: 120 } }),
  food('toast', 'Toast', 20, { portions: [{ label: 'Scheibe', grams: 25 }], defaultServing: { label: 'Scheibe', qty: 2, grams: 50 } }),
  food('wbread', 'Vollkornbrot', 10, { portions: [{ label: 'slice', grams: 45 }] }),
  food('rbread', 'Roggen Brot', 8),
  food('milk', 'Milch 1,5 %', 25, { portions: [{ label: 'ml', grams: 1.03 }], defaultServing: { label: 'ml', qty: 250, grams: 257.5 } }),
  food('creme', 'Crème fraîche', 2),
  food('qa', 'Quick Add', 99, { isQuickAdd: true }),
]

describe('matchItem', () => {
  it('unique: one hit, no alternatives; accents and case do not matter', () => {
    expect(matchItem({ name: 'eier', alternatives: [] }, foods)).toEqual({ kind: 'unique', food: foods[0] })
    expect(matchItem({ name: 'Creme Fraiche', alternatives: [] }, foods)).toMatchObject({ kind: 'unique', food: { id: 'creme' } })
  })
  it('ambiguous: several hits, or alternatives named; up to four candidates, favourites and frequent first', () => {
    const many = [...foods, food('b3', 'Brot hell', 9, { favorite: true }), food('b4', 'Brot dunkel', 9), food('b5', 'Brot Dinkel', 9)]
    const r = matchItem({ name: 'Brot', alternatives: ['Vollkornbrot'] }, many)
    expect(r.kind).toBe('ambiguous')
    if (r.kind !== 'ambiguous') return
    expect(r.candidates).toHaveLength(4)
    expect(r.candidates[0].id).toBe('b3')
    expect(matchItem({ name: 'Toast', alternatives: ['Toastbrot hell'] }, foods).kind).toBe('ambiguous')
  })
  it('a dominant hit is unique', () => {
    const two = [food('a', 'Apfel rot', 30), food('b', 'Apfel grün', 5)]
    expect(matchItem({ name: 'Apfel', alternatives: [] }, two)).toMatchObject({ kind: 'unique', food: { id: 'a' } })
  })
  it('no hit (quick entries are never candidates)', () => {
    expect(matchItem({ name: 'Pizza', alternatives: [] }, foods)).toEqual({ kind: 'none' })
    expect(matchItem({ name: 'Quick Add', alternatives: [] }, foods)).toEqual({ kind: 'none' })
  })
})

describe('resolveAmount', () => {
  it('pieces and slices map to the food’s own unit (German or English names)', () => {
    expect(resolveAmount({ quantity: 2, unit: 'piece' }, foods[0])).toEqual({ amount: 2, portion: { label: 'Stück', grams: 60 } })
    expect(resolveAmount({ quantity: 1, unit: 'slice' }, foods[1])).toEqual({ amount: 1, portion: { label: 'Scheibe', grams: 25 } })
    expect(resolveAmount({ quantity: 2, unit: 'slice' }, foods[2])).toEqual({ amount: 2, portion: { label: 'slice', grams: 45 } })
  })
  it('grams and ml', () => {
    expect(resolveAmount({ quantity: 150, unit: 'g' }, foods[1])).toEqual({ amount: 150, portion: { label: 'g', grams: 1 } })
    expect(resolveAmount({ quantity: 50, unit: 'ml' }, foods[4])).toEqual({ amount: 50, portion: { label: 'ml', grams: 1.03 } })
  })
  it('a unit the food does not have: usual amount × quantity', () => {
    expect(resolveAmount({ quantity: 2, unit: 'cup' }, foods[1])).toEqual({ amount: 4, portion: { label: 'Scheibe', grams: 25 } })
  })
  it('no quantity: the usual amount', () => {
    expect(resolveAmount({ quantity: null, unit: null }, foods[4])).toEqual({ amount: 250, portion: { label: 'ml', grams: 1.03 } })
    expect(resolveAmount({ quantity: null, unit: null }, foods[3])).toEqual({ amount: 100, portion: { label: 'g', grams: 1 } })
  })
})

describe('findFoods', () => {
  const ids = (name: string, list = foods) => findFoods(name, list).map((f) => f.id)

  it('all words of one name in the other, either way; accents and case do not matter', () => {
    expect(ids('brot')).toEqual(['rbread'])
    expect(ids('Roggen Brot mit Butter')).toEqual(['rbread'])
    expect(ids('creme fraiche')).toEqual(['creme'])
    expect(ids('MILCH')).toEqual(['milk'])
  })

  it('never Quick Add, nothing for an empty name', () => {
    expect(ids('Quick Add')).toEqual([])
    expect(ids('')).toEqual([])
    expect(ids('!!')).toEqual([])
  })

  it('favourites first, then by how often they were logged', () => {
    const rice = [food('a', 'Reis', 5), food('b', 'Reis Basmati', 20), food('c', 'Reis Jasmin', 1, { favorite: true })]
    expect(ids('reis', rice)).toEqual(['c', 'b', 'a'])
  })
})
