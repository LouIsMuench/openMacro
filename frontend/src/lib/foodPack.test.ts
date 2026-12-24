import { describe, expect, it } from 'vitest'
import { FOOD_PACK_KIND, packFoods, parseFoodPack } from './foodPack'
import type { FoodItem } from './types'

const food = (id: string, extra: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name: id,
  logCount: 7,
  lastLogged: '2026-11-04',
  per100g: { calories: 100, protein: 5, carbs: 10, fat: 2 },
  ...extra,
})

describe('packFoods', () => {
  it('takes a recipe with its ingredients, each food only once', () => {
    const catalog = [
      food('oats'),
      food('milk'),
      food('porridge', {
        source: 'recipe',
        ingredients: [
          { foodId: 'oats', name: 'oats', grams: 80 },
          { foodId: 'milk', name: 'milk', grams: 200 },
        ],
      }),
      food('unrelated'),
    ]
    const pack = packFoods(catalog, [catalog[2], catalog[0]])
    expect(pack.kind).toBe(FOOD_PACK_KIND)
    expect(pack.foods.map((f) => f.id)).toEqual(['porridge', 'oats', 'milk'])
  })

  it('ignores an ingredient that is no longer in the catalog', () => {
    const recipe = food('soup', { source: 'recipe', ingredients: [{ foodId: 'gone', name: 'gone', grams: 50 }] })
    expect(packFoods([recipe], [recipe]).foods.map((f) => f.id)).toEqual(['soup'])
  })
})

describe('parseFoodPack', () => {
  it('reads a pack and starts its usage history fresh on this device', () => {
    const pack = packFoods([food('oats', { favorite: true })], [food('oats', { favorite: true })])
    const foods = parseFoodPack(JSON.parse(JSON.stringify(pack)), '2026-12-24')!
    expect(foods).toHaveLength(1)
    expect(foods[0]).toMatchObject({ id: 'oats', logCount: 0, lastLogged: '2026-12-24', favorite: false })
  })

  it('refuses anything that is not a pack, and drops unusable entries', () => {
    expect(parseFoodPack(null, '2026-12-24')).toBeNull()
    expect(parseFoodPack({ foods: [] }, '2026-12-24')).toBeNull()
    expect(parseFoodPack({ kind: 'openmacro-state', foods: [] }, '2026-12-24')).toBeNull()
    const mixed = {
      kind: FOOD_PACK_KIND,
      version: 1,
      foods: [food('ok'), { id: '', name: 'x' }, { id: 'y' }, { id: 'z', name: 'z', per100g: { calories: 'lots' } }],
    }
    expect(parseFoodPack(mixed, '2026-12-24')!.map((f) => f.id)).toEqual(['ok'])
  })
})
