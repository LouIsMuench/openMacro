import { describe, expect, it } from 'vitest'
import { createEmptyData } from './appState'
import {
  addUserPortion,
  correctNutrition,
  findDuplicates,
  isEdited,
  mergeFoods,
  mergeRefreshedFood,
  removeUserPortion,
  resetNutrition,
  scaledYield,
  scaleIngredients,
} from './foodEdits'
import { addLogs, entryFromFood, portionsFor, upsertFood } from './foodLog'
import { parseOffProduct } from './openFoodFacts'
import type { FoodItem } from './types'

const offJson = (kcal: number) => ({
  status: 1,
  product: {
    code: '4000000000017',
    product_name: 'Bread',
    nutriments: { 'energy-kcal_100g': kcal, proteins_100g: 8, carbohydrates_100g: 45, fat_100g: 3 },
    serving_quantity: 50,
  },
})
const bread = parseOffProduct(offJson(250), '4000000000017', '2026-11-01')!

describe('own units', () => {
  it('adds, replaces and removes units; grams stay reserved', () => {
    let f = addUserPortion(bread, { label: 'slice', grams: 30 })
    f = addUserPortion(f, { label: 'Slice', grams: 32 })
    expect(f.userPortions).toEqual([{ label: 'Slice', grams: 32 }])
    expect(addUserPortion(f, { label: 'g', grams: 5 })).toBe(f)
    expect(addUserPortion(f, { label: 'x', grams: 0 })).toBe(f)
    expect(portionsFor(f).map((p) => p.label)).toEqual(['g', 'serving', 'Slice'])
    expect(removeUserPortion(f, 'Slice').userPortions).toBeUndefined()
  })

  it('units and corrections survive re-loading the product from Open Food Facts', () => {
    let d = upsertFood(createEmptyData(), bread, 1)
    const mine = correctNutrition(addUserPortion({ ...d.foods[0], favorite: true }, { label: 'slice', grams: 30 }), { calories: 240 })
    d = upsertFood(d, mine, 2)
    // Scanned again, OFF has updated its data meanwhile
    d = upsertFood(d, parseOffProduct(offJson(260), '4000000000017', '2026-11-05')!, 3, { refresh: true })
    const f = d.foods[0]
    expect(d.foods).toHaveLength(1)
    expect(f.userPortions).toEqual([{ label: 'slice', grams: 30 }])
    expect(f.favorite).toBe(true)
    expect(f.per100g!.calories).toBe(240)
    expect(f.originalNutrition!.per100g.calories).toBe(260)
    expect(resetNutrition(f).per100g!.calories).toBe(260)
  })
})

describe('nutrition corrections', () => {
  it('keeps the first original, and correcting back to it clears the mark', () => {
    const a = correctNutrition(bread, { protein: 9 })
    const b = correctNutrition(a, { protein: 10, fat: 4 })
    expect(isEdited(b)).toBe(true)
    expect(b.originalNutrition!.per100g.protein).toBe(8)
    expect(b.per100g).toMatchObject({ protein: 10, fat: 4, calories: 250 })
    const back = correctNutrition(b, { protein: 8, fat: 3 })
    expect(isEdited(back)).toBe(false)
    expect(back.per100g).toEqual(bread.per100g)
    // Saving the reset over the stored food removes the correction
    const d = upsertFood(upsertFood(createEmptyData(), b, 1), resetNutrition(b), 2)
    expect(isEdited(d.foods[0])).toBe(false)
    expect(
      upsertFood(
        upsertFood(createEmptyData(), addUserPortion(bread, { label: 'slice', grams: 30 }), 1),
        bread.userPortions ? bread : removeUserPortion(addUserPortion(bread, { label: 'slice', grams: 30 }), 'slice'),
        2,
      ).foods[0].userPortions,
    ).toBeUndefined()
    expect(resetNutrition(bread)).toBe(bread)
  })
})

describe('recipe scaling', () => {
  const ingredients = [
    { foodId: 'a', name: 'Oats', grams: 80, qty: 80, unit: 'g' },
    { foodId: 'b', name: 'Egg', grams: 120, qty: 2, unit: 'piece' },
    { foodId: 'c', name: 'Salt', grams: 1.5 },
  ]
  it('scales amounts with sensible rounding', () => {
    expect(scaleIngredients(ingredients, 0.5)).toEqual([
      { foodId: 'a', name: 'Oats', grams: 40, qty: 40, unit: 'g' },
      { foodId: 'b', name: 'Egg', grams: 60, qty: 1, unit: 'piece' },
      { foodId: 'c', name: 'Salt', grams: 0.8 },
    ])
    expect(scaleIngredients(ingredients, 3)[1]).toMatchObject({ grams: 360, qty: 6 })
    expect(scaleIngredients(ingredients, 0.37)[0].grams).toBe(29.5)
    expect(scaleIngredients(ingredients, 0)).toBe(ingredients)
    expect(scaledYield({ recipeServings: 4, recipeWeightG: 900 }, 1.5)).toEqual({ servings: 6, weightG: 1350 })
    expect(scaledYield({}, 2)).toEqual({ servings: null, weightG: null })
  })
})

describe('catalog management', () => {
  const food = (id: string, name: string, logCount: number, extra: Partial<FoodItem> = {}): FoodItem => ({
    id,
    name,
    logCount,
    lastLogged: '2026-11-01',
    source: 'custom',
    per100g: { calories: 100, protein: 1, carbs: 1, fat: 1 },
    ...extra,
  })

  it('finds duplicates by name and brand, most used first', () => {
    const foods = [
      food('1', 'Skyr', 2),
      food('2', ' skyr ', 9),
      food('3', 'Skyr', 1, { brand: 'Arla' }),
      food('4', 'Skyr', 1, { source: 'recipe' }),
      food('5', 'Oats', 3),
    ]
    expect(findDuplicates(foods).map((g) => g.map((f) => f.id))).toEqual([['2', '1']])
  })

  it('merging repoints logs, meals and recipe ingredients and adds up usage', () => {
    let d = createEmptyData()
    // (logging the entry below counts as one more use of the dropped food: 5 + 3 + 1)
    const keep = food('k', 'Skyr', 5, { lastLogged: '2026-10-01' })
    const drop = food('d', 'Skyr', 3, { lastLogged: '2026-11-02', favorite: true, barcode: '123', userPortions: [{ label: 'cup', grams: 150 }] })
    const recipe = food('r', 'Bowl', 0, { source: 'recipe', ingredients: [{ foodId: 'd', name: 'Skyr', grams: 200 }] })
    d = {
      ...d,
      foods: [keep, drop, recipe],
      meals: [{ id: 'm', name: 'Breakfast', items: [{ foodId: 'd', name: 'Skyr', qty: 1, unit: 'cup', unitGrams: 150 }], logCount: 0, lastLogged: null }],
    }
    d = addLogs(d, [entryFromFood(drop, 150, '2026-11-02', '08:00', 'l1')], 1)
    const m = mergeFoods(d, 'k', 'd', 9)
    expect(m.foods.map((f) => f.id)).toEqual(['k', 'r'])
    expect(m.foods[0]).toMatchObject({ logCount: 9, lastLogged: '2026-11-02', favorite: true, barcode: '123', userPortions: [{ label: 'cup', grams: 150 }] })
    expect(m.foodLogs[0].foodId).toBe('k')
    expect(m.foodLogs[0].calories).toBe(d.foodLogs[0].calories)
    expect(m.meals[0].items[0].foodId).toBe('k')
    expect(m.foods[1].ingredients![0].foodId).toBe('k')
    expect(m.updatedAt).toBe(9)
    expect(mergeFoods(d, 'k', 'k')).toBe(d)
  })
})

describe('mergeRefreshedFood', () => {
  const mine: FoodItem = {
    id: 'mine',
    name: 'Brot alt',
    logCount: 12,
    lastLogged: '2026-11-01',
    per100g: { calories: 230, protein: 8, carbs: 45, fat: 3 },
    originalNutrition: { per100g: { calories: 250, protein: 8, carbs: 45, fat: 3 } },
    userPortions: [{ label: 'Scheibe', grams: 40 }],
    favorite: true,
  }
  const fresh: FoodItem = {
    id: 'off-1',
    name: 'Brot',
    barcode: '4000000000017',
    logCount: 0,
    lastLogged: '2026-11-10',
    per100g: { calories: 260, protein: 9, carbs: 44, fat: 3 },
  }

  it('takes the fresh product data, keeps id, usage, own units, favorite and the corrected values', () => {
    const m = mergeRefreshedFood(mine, fresh)
    expect(m).toMatchObject({ id: 'mine', name: 'Brot', barcode: '4000000000017', logCount: 12, lastLogged: '2026-11-10', favorite: true })
    expect(m.userPortions).toEqual([{ label: 'Scheibe', grams: 40 }])
    expect(m.per100g).toEqual({ calories: 230, protein: 8, carbs: 45, fat: 3 })
    expect(m.originalNutrition).toEqual({ per100g: { calories: 260, protein: 9, carbs: 44, fat: 3 } })
  })

  it('without corrections the fresh values are in effect', () => {
    const plain = { ...mine, originalNutrition: undefined }
    const m = mergeRefreshedFood(plain, fresh)
    expect(m.per100g).toEqual({ calories: 260, protein: 9, carbs: 44, fat: 3 })
    expect(m.originalNutrition).toBeUndefined()
  })

  it('units and favorite set on the incoming copy win', () => {
    const m = mergeRefreshedFood(mine, { ...fresh, userPortions: [{ label: 'Stück', grams: 60 }], favorite: false })
    expect(m.userPortions).toEqual([{ label: 'Stück', grams: 60 }])
    expect(m.favorite).toBe(false)
  })

  it('a fresh copy without values keeps the old original', () => {
    const m = mergeRefreshedFood(mine, { ...fresh, per100g: undefined })
    expect(m.per100g).toEqual({ calories: 230, protein: 8, carbs: 45, fat: 3 })
    expect(m.originalNutrition).toEqual({ per100g: { calories: 250, protein: 8, carbs: 45, fat: 3 } })
  })
})

describe('duplicate detection with the shared name normalisation', () => {
  it('ignores inner spaces, case and accents in name and brand', () => {
    const f = (id: string, name: string, brand?: string): FoodItem => ({
      id,
      name,
      brand,
      logCount: 0,
      lastLogged: '2026-11-01',
      per100g: { calories: 1, protein: 0, carbs: 0, fat: 0 },
    })
    const groups = findDuplicates([f('1', 'Skyr  Natur', 'Arla'), f('2', 'skyr natür ', ' ARLA'), f('3', 'Skyr', 'Arla')])
    expect(groups.map((g) => g.map((x) => x.id).sort())).toEqual([['1', '2']])
  })
})
