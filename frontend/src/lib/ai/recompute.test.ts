import { describe, expect, it } from 'vitest'
import type { FoodItem } from '../types'
import { newFoodKey } from './newFoods'
import { scoreSuggestion } from './recompute'

const foods: FoodItem[] = [
  { id: 'oats', name: 'Oats', logCount: 1, lastLogged: '2026-11-01', per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7 } },
  { id: 'milk', name: 'Milk', logCount: 1, lastLogged: '2026-11-01', per100g: { calories: 47, protein: 3.4, carbs: 4.8, fat: 1.5 } },
]
const targets = { kcal: 2000, proteinG: 150, fatG: 60, carbsG: 220 }
const eaten = { calories: 1200, protein: 100, fat: 40, carbs: 120 }

describe('scoreSuggestion', () => {
  it('computes every part, the sum and the day afterwards in the app', () => {
    const r = scoreSuggestion(
      [
        { id: 'oats', grams: 60 },
        { id: 'milk', grams: 200 },
      ],
      foods,
      eaten,
      targets,
    )
    expect(r.parts.map((p) => p.nutrients.calories)).toEqual([223.2, 94])
    expect(r.sum).toEqual({ calories: 317, protein: 14.9, fat: 7.2, carbs: 44.8 })
    expect(r.after.calories).toMatchObject({ before: 1200, added: 317, after: 1517, target: 2000 })
    expect(r.after.protein.after).toBeCloseTo(114.9)
  })
  it('leaves out foods that are gone from the catalog', () => {
    const r = scoreSuggestion([{ id: 'gone', grams: 100 }], foods, eaten, targets)
    expect(r.parts).toEqual([])
    expect(r.sum.calories).toBe(0)
  })
  it('new foods are scored with the food they were resolved to', () => {
    const banana: FoodItem = {
      id: 'b',
      name: 'Banane',
      logCount: 0,
      lastLogged: '2026-11-01',
      estimated: true,
      per100g: { calories: 89, protein: 1.1, carbs: 20.2, fat: 0.3 },
    }
    const r = scoreSuggestion(
      [
        { id: 'oats', grams: 60 },
        { id: '', name: ' banane', grams: 120, estimate: null },
        { id: '', name: 'Unbekannt', grams: 50, estimate: null },
      ],
      foods,
      eaten,
      targets,
      new Map([[newFoodKey('Banane'), banana]]),
    )
    expect(r.parts.map((p) => [p.food.id, p.newKey])).toEqual([
      ['oats', undefined],
      ['b', newFoodKey('Banane')],
    ])
    expect(r.parts[1].nutrients.calories).toBeCloseTo(106.8)
    expect(r.sum.calories).toBeCloseTo(223.2 + 106.8)
  })
})
