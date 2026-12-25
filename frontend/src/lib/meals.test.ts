import { describe, expect, it } from 'vitest'
import { createEmptyData, SCHEMA_VERSION } from './appState'
import { entryFromFood, GRAMS, quickAddEntry } from './foodLog'
import {
  defaultMealName,
  withItemQty,
  markMealLogged,
  mealFromEntries,
  mealFromParts,
  mealToParts,
  mealTotals,
  relinkMeals,
  removeMeal,
  searchMeals,
  upsertMeal,
} from './meals'
import { migrateAppData } from './migrations'
import type { FoodItem } from './types'

const oats: FoodItem = {
  id: 'oats',
  name: 'Haferflocken',
  logCount: 5,
  lastLogged: '2026-11-01',
  per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7 },
}
const toast: FoodItem = {
  id: 'toast',
  name: 'Toast',
  logCount: 2,
  lastLogged: '2026-11-01',
  per100g: { calories: 260, protein: 8, carbs: 47, fat: 3 },
  portions: [{ label: 'slice', grams: 37.5 }],
}
const catalog = [oats, toast]

describe('saved meals', () => {
  it('saves plate items with amount and unit, skipping empty amounts', () => {
    const m = mealFromParts('m1', ' Breakfast ', [
      { food: oats, qty: 80, portion: GRAMS },
      { food: toast, qty: 2, portion: { label: 'slice', grams: 37.5 } },
      { food: toast, qty: 0, portion: GRAMS },
    ])
    expect(m).toEqual({
      id: 'm1',
      name: 'Breakfast',
      logCount: 0,
      lastLogged: null,
      items: [
        { foodId: 'oats', name: 'Haferflocken', qty: 80, unit: 'g', unitGrams: 1 },
        { foodId: 'toast', name: 'Toast', qty: 2, unit: 'slice', unitGrams: 37.5 },
      ],
    })
  })

  it('restores the plate, using the food’s current unit weight and reporting deleted foods', () => {
    const m = mealFromParts('m1', 'B', [
      { food: oats, qty: 80, portion: GRAMS },
      { food: toast, qty: 2, portion: { label: 'slice', grams: 30 } },
    ])
    const { parts, missing } = mealToParts(m, catalog)
    expect(parts.map((p) => [p.food.id, p.qty, p.portion.grams])).toEqual([
      ['oats', 80, 1],
      ['toast', 2, 37.5],
    ])
    expect(missing).toEqual([])
    expect(mealToParts(m, [toast]).missing).toEqual(['Haferflocken'])
    expect(mealTotals(m, catalog).calories).toBe(298 + 195) // per-item values are rounded like logged entries
  })

  it('builds a meal from logged entries, skipping quick adds and unknown foods', () => {
    const entries = [
      entryFromFood(oats, 80, '2026-11-05', '08:00', 'e1'),
      { ...entryFromFood(toast, 2, '2026-11-05', '08:00', 'e2', { label: 'slice', grams: 37.5 }), foodId: undefined }, // imported: matched by name
      quickAddEntry({ name: 'Coffee', calories: 20, protein: 1, carbs: 2, fat: 1 }, '2026-11-05', '08:00', 'e3'),
    ]
    const { meal, skipped } = mealFromEntries('m2', 'Breakfast', entries, catalog)
    expect(meal.items.map((i) => [i.foodId, i.qty, i.unit])).toEqual([
      ['oats', 80, 'g'],
      ['toast', 2, 'slice'],
    ])
    expect(skipped).toEqual(['Coffee'])
  })

  it('matches imported entries by name regardless of case, accents and spaces', () => {
    const named = (foodName: string, id: string) => ({ ...entryFromFood(oats, 80, '2026-11-05', '08:00', id), foodId: undefined, foodName })
    const spaced = { ...oats, id: 'spaced', name: 'Hafer Flocken' }
    const { meal, skipped } = mealFromEntries('m3', 'B', [named(' HÄFERFLOCKEN', 'e1'), named('hafer   flocken', 'e2')], [oats, spaced])
    expect(meal.items.map((i) => i.foodId)).toEqual(['oats', 'spaced'])
    expect(skipped).toEqual([])
  })

  it('searches by meal or ingredient name, favorites and frequent meals first', () => {
    const a = { ...mealFromParts('a', 'Breakfast', [{ food: oats, qty: 80, portion: GRAMS }]), logCount: 1 }
    const b = { ...mealFromParts('b', 'Toast plate', [{ food: toast, qty: 2, portion: GRAMS }]), logCount: 9 }
    const c = { ...mealFromParts('c', 'Shake', [{ food: oats, qty: 30, portion: GRAMS }]), favorite: true }
    expect(searchMeals([a, b, c], '').map((m) => m.id)).toEqual(['c', 'b', 'a'])
    expect(searchMeals([a, b, c], 'hafer').map((m) => m.id)).toEqual(['c', 'a'])
  })

  it('stores, counts and removes meals in the app data', () => {
    let d = upsertMeal(createEmptyData(), mealFromParts('a', 'A', [{ food: oats, qty: 1, portion: GRAMS }]), 1)
    d = upsertMeal(d, { ...d.meals[0], name: 'A2' }, 2)
    expect(d.meals.map((m) => m.name)).toEqual(['A2'])
    d = markMealLogged(d, 'a', '2026-11-05', 3)
    d = markMealLogged(d, 'a', '2026-11-03', 4)
    expect(d.meals[0]).toMatchObject({ logCount: 2, lastLogged: '2026-11-05' })
    expect(removeMeal(d, 'a', 5).meals).toEqual([])
  })

  it('ranks meals usually eaten around the hour first, and edits amounts', () => {
    const breakfast = {
      ...mealFromParts('b', 'Breakfast', [
        { food: oats, qty: 80, portion: GRAMS },
        { food: toast, qty: 2, portion: GRAMS },
      ]),
      logCount: 1,
      lastHour: 8,
    }
    const dinner = { ...mealFromParts('d', 'Dinner', [{ food: oats, qty: 30, portion: GRAMS }]), logCount: 9, lastHour: 19 }
    expect(searchMeals([breakfast, dinner], '', 8).map((m) => m.id)).toEqual(['b', 'd'])
    expect(searchMeals([breakfast, dinner], '').map((m) => m.id)).toEqual(['d', 'b'])
    expect(withItemQty(breakfast, 'oats', 100).items[0].qty).toBe(100)
    expect(withItemQty(breakfast, 'oats', 0).items.map((i) => i.foodId)).toEqual(['toast'])
    const d = markMealLogged(upsertMeal(createEmptyData(), breakfast, 1), 'b', '2026-11-05', 2, 7)
    expect(d.meals[0].lastHour).toBe(7)
  })

  it('suggests a name by time of day', () => {
    expect([7, 12, 16, 19, 23, 2].map(defaultMealName)).toEqual(['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Snack', 'Snack'])
  })

  it('older data gets an empty meal list (schema v1 → v2)', () => {
    const { meals: _m, ...v1 } = { ...createEmptyData(), schemaVersion: 1 }
    expect(migrateAppData(v1).meals).toEqual([])
    expect(migrateAppData(v1).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('relinkMeals', () => {
  it('follows the name into a replaced catalog; a food that is gone is missing, never another one', () => {
    const meal = mealFromParts('m', 'M', [
      { food: { ...oats, id: 'imp-food-0' }, qty: 80, portion: GRAMS },
      { food: { ...toast, id: 'imp-food-1' }, qty: 50, portion: GRAMS },
    ])
    const foods = [
      { ...oats, id: 'imp-food-1' },
      { ...toast, id: 'imp-food-0', name: 'Eel' },
    ]
    const [linked] = relinkMeals({ ...createEmptyData(), foods, meals: [meal] }).meals
    const { parts, missing } = mealToParts(linked, foods)
    expect(parts.map((p) => p.food.name)).toEqual(['Haferflocken'])
    expect(missing).toEqual(['Toast'])
  })
})
