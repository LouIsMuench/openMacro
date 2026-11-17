import { describe, expect, it } from 'vitest'
import type { FoodItem } from '../types'
import { catalogFood, collectNewFoods, estimatedFood, MAX_NEW_LOOKUPS, newFoodKey, pickAlternative, resolveNewFood } from './newFoods'

const food = (id: string, name: string, kcal = 100): FoodItem => ({
  id,
  name,
  logCount: 1,
  lastLogged: '2026-11-01',
  per100g: { calories: kcal, protein: 5, carbs: 10, fat: 2 },
})
const est = { kcal: 89, protein: 1.1, fat: 0.3, carbs: 20.2 }
const id = () => 'est1'

describe('collectNewFoods', () => {
  it('distinct new foods only, same name in any case once, the first estimate wins', () => {
    const refs = collectNewFoods([
      { id: 'oats', grams: 50 },
      { id: '', name: 'Banane', grams: 100, estimate: null },
      { id: '', name: 'banane ', grams: 80, estimate: est },
      { id: '', name: 'Reis', grams: 90, estimate: null },
    ])
    expect(refs.map((r) => [r.key, r.name, r.estimate])).toEqual([
      [newFoodKey('Banane'), 'Banane', est],
      [newFoodKey('Reis'), 'Reis', null],
    ])
    expect(newFoodKey('Banane')).toBe(newFoodKey(' banane'))
  })
  it('limits the number of lookups', () => {
    const parts = Array.from({ length: 10 }, (_, i) => ({ id: '', name: `Food${i}`, grams: 10, estimate: null }))
    expect(collectNewFoods(parts)).toHaveLength(MAX_NEW_LOOKUPS)
  })
})

describe('resolveNewFood: catalog → Open Food Facts → estimate', () => {
  const ref = { key: newFoodKey('Banane'), name: 'Banane', estimate: est }
  const off = [food('o1', 'Banane Bio'), food('o2', 'Banane getrocknet'), food('o3', 'Bananenchips'), food('o4', 'Banane Pulver'), food('o5', 'Banane X')]

  it('the own catalog wins, nothing is searched', () => {
    const r = resolveNewFood(ref, [food('c1', 'Banane')], off, '2026-11-12', id)
    expect(r).toMatchObject({ source: 'catalog', food: { id: 'c1' }, alternatives: [] })
  })
  it('then the best Open Food Facts hit, with up to three alternatives', () => {
    const r = resolveNewFood(ref, [food('c2', 'Hafer')], off, '2026-11-12', id)
    expect(r?.source).toBe('off')
    expect(r?.food.id).toBe('o1')
    expect(r?.alternatives.map((f) => f.id)).toEqual(['o2', 'o3', 'o4'])
  })
  it('hits without energy are ignored', () => {
    const noKcal: FoodItem = { ...food('o9', 'Banane leer'), per100g: { calories: null, protein: 1, carbs: 1, fat: 1 } }
    expect(resolveNewFood(ref, [], [noKcal], '2026-11-12', id)?.source).toBe('estimate')
  })
  it('without a hit (or offline) the estimate is used and marked', () => {
    for (const hits of [[], null]) {
      const r = resolveNewFood(ref, [], hits, '2026-11-12', id)
      expect(r?.source).toBe('estimate')
      expect(r?.food).toMatchObject({ id: 'est1', name: 'Banane', estimated: true, per100g: { calories: 89, protein: 1.1, carbs: 20.2, fat: 0.3 } })
    }
  })
  it('nothing at all → null', () => {
    expect(resolveNewFood({ ...ref, estimate: null }, [], [], '2026-11-12', id)).toBeNull()
  })
})

describe('pickAlternative', () => {
  it('swaps the chosen hit with the best one', () => {
    const r = { source: 'off' as const, food: food('o1', 'A'), alternatives: [food('o2', 'B'), food('o3', 'C')] }
    const p = pickAlternative(r, r.alternatives[1])
    expect(p.food.id).toBe('o3')
    expect(p.alternatives.map((f) => f.id)).toEqual(['o1', 'o2'])
  })
  it('only Open Food Facts hits can be swapped', () => {
    const r = { source: 'estimate' as const, food: food('e', 'E'), alternatives: [] }
    expect(pickAlternative(r, food('x', 'X'))).toBe(r)
  })
})

describe('catalogFood', () => {
  it('the best catalog hit that has values per 100 g', () => {
    const noValues = { ...food('a', 'Banane'), per100g: undefined }
    expect(catalogFood('banane', [noValues, food('b', 'Banane Bio')])?.id).toBe('b')
    expect(catalogFood('Reis', [noValues, food('b', 'Banane Bio')])).toBeUndefined()
    expect(catalogFood('Banane', [noValues])).toBeUndefined()
  })
})

describe('estimatedFood', () => {
  it('a custom food marked estimated, values taken from the estimate', () => {
    expect(estimatedFood('Banane', est, '2026-11-16', 'est1')).toEqual({
      id: 'est1',
      name: 'Banane',
      logCount: 0,
      lastLogged: '2026-11-16',
      source: 'custom',
      estimated: true,
      per100g: { calories: 89, protein: 1.1, carbs: 20.2, fat: 0.3 },
    })
  })
})
