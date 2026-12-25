import { describe, expect, it } from 'vitest'
import { FOOD_PACK_KIND, newFromPack, packFoods, parseFoodPack } from './foodPack'
import type { FoodItem } from './types'

const TODAY = '2026-12-24'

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
    const pack = packFoods(catalog, [catalog[2], catalog[0]], TODAY)
    expect(pack.kind).toBe(FOOD_PACK_KIND)
    expect(pack.foods.map((f) => f.id)).toEqual(['porridge', 'oats', 'milk'])
  })

  it('carries none of the sender’s own use of a food', () => {
    const pack = packFoods([food('oats', { favorite: true })], [food('oats', { favorite: true })], TODAY)
    expect(pack.foods[0]).toMatchObject({ logCount: 0, lastLogged: TODAY })
    expect(pack.foods[0].favorite).toBeUndefined()
  })

  it('ignores an ingredient that is no longer in the catalog', () => {
    const recipe = food('soup', { source: 'recipe', ingredients: [{ foodId: 'gone', name: 'gone', grams: 50 }] })
    expect(packFoods([recipe], [recipe], TODAY).foods.map((f) => f.id)).toEqual(['soup'])
  })
})

describe('parseFoodPack', () => {
  it('reads a pack and starts its usage history fresh on this device', () => {
    const oats = food('oats', { brand: 'Shop', userPortions: [{ label: 'cup', grams: 40 }] })
    const pack = packFoods([oats], [oats], TODAY)
    const foods = parseFoodPack(JSON.parse(JSON.stringify(pack)), TODAY)!
    expect(foods).toHaveLength(1)
    expect(foods[0]).toMatchObject({ id: 'oats', logCount: 0, lastLogged: TODAY, per100g: { calories: 100, protein: 5 } })
    expect(foods[0].favorite).toBeUndefined()
    expect(foods[0].userPortions).toEqual([{ label: 'cup', grams: 40 }])
  })

  it('refuses anything that is not a pack', () => {
    expect(parseFoodPack(null, TODAY)).toBeNull()
    expect(parseFoodPack({ foods: [] }, TODAY)).toBeNull()
    expect(parseFoodPack({ kind: 'openmacro-state', foods: [] }, TODAY)).toBeNull()
    expect(parseFoodPack({ kind: FOOD_PACK_KIND, foods: 'nope' }, TODAY)).toBeNull()
  })

  it('drops entries without an id, a name or calories', () => {
    const pack = {
      kind: FOOD_PACK_KIND,
      version: 1,
      foods: [
        food('ok'),
        { id: '', name: 'x', per100g: { calories: 1 } },
        { id: 'y', per100g: { calories: 1 } },
        { id: 'z', name: 'z' },
        { id: 'q', name: 'q', per100g: { calories: 'lots' } },
      ],
    }
    expect(parseFoodPack(pack, TODAY)!.map((f) => f.id)).toEqual(['ok'])
  })

  it('takes only known fields, and only sane values', () => {
    const hostile = {
      kind: FOOD_PACK_KIND,
      version: 1,
      foods: [
        {
          id: 'x',
          name: '  Spaced  ',
          per100g: { calories: 120, protein: -5, carbs: Number.POSITIVE_INFINITY, fat: 3, fiber: 2 },
          micros100g: { 'Iron (mg)': 4, 'Bad (mg)': 'x', 'Huge (mg)': 1e9 },
          portions: [
            { label: 'slice', grams: 30 },
            { label: '', grams: 10 },
            { label: 'zero', grams: 0 },
          ],
          defaultServing: { label: 'slice', qty: 1, grams: 30 },
          source: 'nonsense',
          favorite: true,
          logCount: 999,
          isQuickAdd: true,
          sources: { steps: 'health' },
          __proto__: { polluted: true },
          somethingElse: 'dropped',
        },
      ],
    }
    const f = parseFoodPack(hostile, TODAY)![0] as FoodItem & { somethingElse?: unknown; sources?: unknown }
    expect(f.name).toBe('Spaced')
    expect(f.per100g).toEqual({ calories: 120, protein: 0, carbs: 0, fat: 3, fiber: 2 })
    expect(f.micros100g).toEqual({ 'Iron (mg)': 4 })
    expect(f.portions).toEqual([{ label: 'slice', grams: 30 }])
    expect(f.source).toBe('custom')
    expect(f.favorite).toBeUndefined()
    expect(f.logCount).toBe(0)
    expect(f.isQuickAdd).toBeUndefined()
    expect(f.sources).toBeUndefined()
    expect(f.somethingElse).toBeUndefined()
  })
})

describe('newFromPack', () => {
  it('adds only what the catalog does not have, by id and by barcode', () => {
    const catalog = [food('oats'), food('my-milk', { barcode: '4001' })]
    const pack = [food('oats', { name: 'their oats' }), food('their-milk', { barcode: '4001' }), food('honey')]
    expect(newFromPack(catalog, pack).map((f) => f.id)).toEqual(['honey'])
    expect(newFromPack([...catalog, food('honey')], pack)).toEqual([])
  })

  it('numbered ids of two spreadsheet imports are not the same food: the name decides', () => {
    const catalog = [food('imp-food-0', { name: 'Apple' }), food('imp-food-1', { name: 'Rice' })]
    const pack = [
      food('imp-food-0', { name: 'Quark' }),
      food('imp-food-5', { name: 'rice' }),
      food('bowl', {
        source: 'recipe',
        ingredients: [
          { foodId: 'imp-food-0', name: 'Quark', grams: 200 },
          { foodId: 'imp-food-5', name: 'rice', grams: 100 },
        ],
      }),
    ]
    const added = newFromPack(catalog, pack)
    expect(added.map((f) => [f.id, f.name])).toEqual([
      ['imp-food-0-p2', 'Quark'],
      ['bowl', 'bowl'],
    ])
    expect(added[1].ingredients?.map((i) => i.foodId)).toEqual(['imp-food-0-p2', 'imp-food-1'])
    expect(newFromPack([...catalog, ...added], pack)).toEqual([]) // the same file again adds nothing
  })

  it('a recipe uses your copy of a product you already have', () => {
    const recipe = food('porridge', {
      source: 'recipe',
      ingredients: [
        { foodId: 'their-milk', name: 'milk', grams: 200 },
        { foodId: 'honey', name: 'honey', grams: 10 },
      ],
    })
    const [added] = newFromPack([food('my-milk', { barcode: '4001' })], [recipe, food('their-milk', { barcode: '4001' })])
    expect(added.ingredients?.map((i) => i.foodId)).toEqual(['my-milk', 'honey'])
  })
})
