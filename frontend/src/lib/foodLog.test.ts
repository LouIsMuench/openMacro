import { afterEach, describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, type AppData } from './appState'
import { setEnergyUnit } from './format'
import {
  addLogs,
  findFoodFor,
  foodMatcher,
  caloriesFromInput,
  convertAmount,
  hourOf,
  itemNutrients,
  itemValid,
  plateEntry,
  plateGrams,
  plateNutrients,
  prefillFromEntry,
  restoreItems,
  unitText,
  buildRecipe,
  calorieShares,
  duplicateFood,
  explodeRecipe,
  foodShareText,
  recipeToCustom,
  removeFood,
  copyLogs,
  copyLogsToDates,
  amountWeight,
  defaultAmount,
  startAmount,
  defaultServingFor,
  editorPortions,
  lastAmount,
  foodAtGrams,
  deleteLogs,
  entryFromFood,
  entryGrams,
  formatEntryAmount,
  GRAMS,
  groupByHour,
  portionLabel,
  portionsFor,
  scaleQuickValues,
  setEntryPortion,
  kcalFromMacros,
  moveLogs,
  quickAddEntry,
  scaleEntry,
  searchFoods,
  sumNutrients,
  upsertFood,
  isGramEditable,
  logsByDate,
  nutrientsForGrams,
  recipeWeight,
  scaleMicros,
  updateLog,
} from './foodLog'
import type { FoodItem } from './types'

const oats: FoodItem = {
  id: 'f-oats',
  name: 'Haferflocken',
  logCount: 10,
  lastLogged: '2026-11-01',
  per100g: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7 },
  defaultServing: { label: 'g', qty: 1, grams: 60 },
}
const skyr: FoodItem = {
  id: 'f-skyr',
  name: 'Skyr Natur',
  brand: 'Arla',
  barcode: '4000000000001',
  logCount: 30,
  lastLogged: '2026-11-02',
  per100g: { calories: 63, protein: 11, carbs: 4, fat: 0.2 },
}
const quick: FoodItem = {
  id: 'f-q',
  name: 'Quick Add',
  isQuickAdd: true,
  logCount: 99,
  lastLogged: '2026-11-02',
  per100g: { calories: 100, protein: 0, carbs: 0, fat: 0 },
}

let n = 0
const id = () => `e${++n}`

function base(): AppData {
  const d = initFromOnboarding(
    createEmptyData(),
    {
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'moderate',
      goalRatePctPerWeek: 0,
      date: '2026-11-04',
    },
    1,
  )
  return { ...d, foods: [oats, skyr, quick] }
}

describe('nutrient math', () => {
  it('Quick Add kcal = 4P + 4C + 9F', () => {
    expect(kcalFromMacros(30, 50, 10)).toBe(410)
    expect(kcalFromMacros(NaN, 10, 0)).toBe(40)
  })

  it('creates entries from per-100 g values', () => {
    const e = entryFromFood(oats, 60, '2026-11-04', '08:00', 'x')
    expect(e).toMatchObject({ foodId: 'f-oats', servingSize: 'g', servingQty: 60, servingWeightG: 1, calories: 223.2, protein: 8.1, carbs: 35.2, fat: 4.2 })
    expect(entryGrams(e)).toBe(60)
  })

  it('reads imported amounts as qty × unit weight', () => {
    expect(entryGrams({ servingQty: 210, servingWeightG: 1 })).toBe(210)
    expect(entryGrams({ servingQty: 2, servingWeightG: 40 })).toBe(80)
    expect(entryGrams({ servingQty: null, servingWeightG: null })).toBeNull()
  })

  it('scales an entry (incl. micros) to new grams', () => {
    const e = { ...entryFromFood(oats, 60, '2026-11-04', '08:00', 'x'), micros: { 'Iron (mg)': 2.4 } }
    const s = scaleEntry(e, 90)
    expect(s).toMatchObject({ servingWeightG: 1, servingQty: 90, calories: 335 })
    expect(s.protein).toBeCloseTo(12.15, 0)
    expect(s.micros['Iron (mg)']).toBe(3.6)
    expect(scaleEntry(quickAddEntry({ calories: 500 }, '2026-11-04', '12:00', 'q'), 50).calories).toBe(500) // no grams → unchanged

    // Imported "2 servings à 40 g" → 120 g keeps the 40 g unit: 3 servings, nutrients × 1.5.
    const imported = {
      ...quickAddEntry({ calories: 300, protein: 10 }, '2026-11-04', '12:00', 'm'),
      foodName: 'Brot',
      servingSize: 'serving',
      servingQty: 2,
      servingWeightG: 40,
    }
    expect(scaleEntry(imported, 120)).toMatchObject({ servingQty: 3, servingWeightG: 40, calories: 450, protein: 15 })
  })

  it('sums and groups by hour', () => {
    const a = entryFromFood(oats, 100, '2026-11-04', '08:30', 'a')
    const b = quickAddEntry({ calories: 200, protein: 20, carbs: 10, fat: 8 }, '2026-11-04', '08:00', 'b')
    const c = entryFromFood(skyr, 200, '2026-11-04', '15:00', 'c')
    expect(sumNutrients([a, b, c])).toEqual({ calories: 698, protein: 55.5, carbs: 76.7, fat: 15.4 })
    const g = groupByHour([a, b, c])
    expect([...g.keys()]).toEqual([8, 15])
    expect(g.get(8)!.map((e) => e.id)).toEqual(['b', 'a'])
  })
})

describe('log mutations keep day totals in sync', () => {
  it('add → day calories/macros, usage counters bumped', () => {
    const d = addLogs(base(), [entryFromFood(oats, 100, '2026-11-04', '08:00', id()), entryFromFood(skyr, 200, '2026-11-04', '09:00', id())], 5)
    expect(d.days['2026-11-04']).toMatchObject({ scaleWeight: 80, calories: 498, protein: 35.5, isPartial: true })
    expect(d.foods.find((f) => f.id === 'f-oats')!.logCount).toBe(11)
    expect(d.updatedAt).toBe(5)
  })

  it('edit grams, move, copy, delete', () => {
    let d = addLogs(base(), [{ ...entryFromFood(oats, 100, '2026-11-04', '08:00', 'o1') }])
    d = updateLog(d, 'o1', (e) => scaleEntry(e, 250))
    expect(d.days['2026-11-04'].calories).toBe(930)

    d = copyLogs(d, ['o1'], '2026-11-05', '07:00', () => 'o2')
    expect(d.foodLogs.find((l) => l.id === 'o2')).toMatchObject({ date: '2026-11-05', time: '07:00', calories: 930 })
    expect(d.days['2026-11-05'].calories).toBe(930)

    d = moveLogs(d, ['o1'], '2026-11-05', '12:00')
    expect(d.days['2026-11-04'].calories).toBeNull()
    expect(d.days['2026-11-05'].calories).toBe(1860)
    expect(d.days['2026-11-05'].isPartial).toBe(false)

    d = deleteLogs(d, ['o1', 'o2'])
    expect(d.foodLogs).toHaveLength(0)
    expect(d.days['2026-11-05'].calories).toBeNull()
  })

  it('copy to several days: own copies per day, keeps times; move removes the originals', () => {
    let n = 0
    const nid = () => `c${++n}`
    let d = addLogs(base(), [entryFromFood(oats, 100, '2026-11-04', '08:00', 'o1'), entryFromFood(skyr, 200, '2026-11-04', '09:00', 's1')])
    const dates = ['2026-11-09', '2026-11-10', '2026-11-10']
    d = copyLogsToDates(d, ['o1', 's1'], dates, undefined, nid)
    expect(d.foodLogs).toHaveLength(6) // duplicates in `dates` count once
    expect(d.foodLogs.filter((l) => l.date === '2026-11-10').map((l) => l.time)).toEqual(['08:00', '09:00'])
    expect(d.days['2026-11-09'].calories).toBe(d.days['2026-11-04'].calories)
    expect(new Set(d.foodLogs.map((l) => l.id)).size).toBe(6)

    d = copyLogsToDates(d, ['o1', 's1'], ['2026-11-12'], '18:00', nid, { removeSource: true })
    expect(d.foodLogs.some((l) => l.id === 'o1' || l.id === 's1')).toBe(false)
    expect(d.days['2026-11-04'].calories).toBeNull()
    expect(d.foodLogs.filter((l) => l.date === '2026-11-12').map((l) => l.time)).toEqual(['18:00', '18:00'])

    expect(copyLogsToDates(d, ['missing'], ['2026-11-13'], undefined, nid)).toBe(d)
    expect(copyLogsToDates(d, ['c1'], [], undefined, nid)).toBe(d)
  })

  it('upsertFood merges by barcode and keeps usage', () => {
    const d = upsertFood(base(), { ...skyr, id: 'off-4000000000001', name: 'Skyr (OFF)', logCount: 0 })
    expect(d.foods).toHaveLength(3)
    expect(d.foods.find((f) => f.barcode === skyr.barcode)).toMatchObject({ id: 'f-skyr', name: 'Skyr (OFF)', logCount: 30 })
  })
})

describe('catalog', () => {
  it('searches tokens across name/brand, most used first, hides quick add', () => {
    expect(searchFoods(base().foods, '').map((f) => f.id)).toEqual(['f-skyr', 'f-oats'])
    expect(searchFoods(base().foods, 'arla sky').map((f) => f.id)).toEqual(['f-skyr'])
    expect(searchFoods(base().foods, 'hafer').map((f) => f.id)).toEqual(['f-oats'])
    expect(searchFoods(base().foods, 'quick')).toEqual([])
  })

  it('builds a recipe per 100 g of the finished dish', () => {
    const r = buildRecipe(
      'r1',
      ' Overnight Oats ',
      [
        { food: oats, grams: 60 },
        { food: skyr, grams: 200 },
      ],
      { today: '2026-11-04' },
    )
    // 223.2 + 126 = 349.2 kcal over 260 g
    expect(r).toMatchObject({ name: 'Overnight Oats', source: 'recipe', defaultServing: { grams: 260 } })
    expect(r.per100g).toMatchObject({ calories: 134, protein: 11.6 })
    const cooked = buildRecipe('r2', 'X', [{ food: oats, grams: 100 }], { cookedWeightG: 250, today: '2026-11-04' })
    expect(cooked.per100g!.calories).toBe(149)
  })
})

describe('recipes: servings, explode, to custom, duplicate, delete, favorites', () => {
  const r = buildRecipe(
    'r',
    'Bowl',
    [
      { food: oats, grams: 60, qty: 60, unit: 'g' },
      { food: skyr, grams: 200 },
    ],
    { servings: 4, cookedWeightG: 300, today: '2026-11-05' },
  )

  it('splits the dish into servings of total weight / servings', () => {
    expect(r).toMatchObject({
      recipeServings: 4,
      recipeWeightG: 300,
      defaultServing: { label: 'serving', qty: 1, grams: 75 },
      portions: [{ label: 'serving', grams: 75 }],
    })
    expect(r.ingredients![0]).toEqual({ foodId: 'f-oats', name: 'Haferflocken', grams: 60, qty: 60, unit: 'g' })
    expect(r.ingredients![1]).toEqual({ foodId: 'f-skyr', name: 'Skyr Natur', grams: 200 })
  })

  it('explodes an amount into scaled ingredients and reports missing ones', () => {
    // 75 g = one quarter of the 300 g dish
    expect(explodeRecipe(r, 75, [oats, skyr])).toEqual({
      items: [
        { food: oats, grams: 15 },
        { food: skyr, grams: 50 },
      ],
      missing: [],
    })
    expect(explodeRecipe(r, 150, [skyr]).missing).toEqual(['Haferflocken'])
  })

  it('converts to a custom food and duplicates without barcode', () => {
    const c = recipeToCustom({ ...r, favorite: true, logCount: 7 }, 'c1', '2026-11-05')
    expect(c).toMatchObject({ id: 'c1', source: 'custom', logCount: 0, favorite: false, per100g: r.per100g, portions: r.portions })
    expect(c.ingredients).toBeUndefined()
    const d = duplicateFood(skyr, 'd1', '2026-11-05')
    expect(d).toMatchObject({ id: 'd1', name: 'Skyr Natur (copy)', logCount: 0 })
    expect(d.barcode).toBeUndefined()
  })

  it('builds share text for foods and recipes', () => {
    expect(foodShareText(skyr)).toBe('Skyr Natur (Arla)\nPer 100 g: 63 kcal · 11 g protein · 0 g fat · 4 g carbs')
    expect(foodShareText(r).split('\n').slice(2)).toEqual(['', 'Ingredients (4 servings):', '- Haferflocken: 60 g', '- Skyr Natur: 200 g'])
  })

  it('deletes catalog items and sorts favorites first', () => {
    const data = { ...createEmptyData(), foods: [oats, skyr] }
    expect(removeFood(data, 'f-oats', 1).foods).toEqual([skyr])
    expect(searchFoods([oats, { ...skyr, logCount: 0 }], '').map((f) => f.id)).toEqual(['f-oats', 'f-skyr'])
    expect(searchFoods([oats, { ...skyr, logCount: 0, favorite: true }], '').map((f) => f.id)).toEqual(['f-skyr', 'f-oats'])
  })
})

describe('micronutrients flow into entries and recipes', () => {
  const muesli: FoodItem = {
    id: 'm',
    name: 'Müsli',
    logCount: 0,
    lastLogged: '2026-11-05',
    per100g: { calories: 380, protein: 10, carbs: 60, fat: 8, fiber: 9 },
    micros100g: { 'Sodium (mg)': 200, 'Iron (mg)': 4.2 },
  }
  it('entryFromFood scales micros to the logged amount', () => {
    expect(entryFromFood(muesli, 50, '2026-11-05', '08:00', 'x').micros).toEqual({ 'Sodium (mg)': 100, 'Iron (mg)': 2.1 })
  })
  it('recipes sum fiber and micros per 100 g of the dish', () => {
    const r = buildRecipe(
      'r',
      'Bowl',
      [
        { food: muesli, grams: 100 },
        { food: { ...oats, micros100g: { 'Sodium (mg)': 10 } }, grams: 100 },
      ],
      { today: '2026-11-05' },
    )
    expect(r.micros100g).toEqual({ 'Sodium (mg)': 105, 'Iron (mg)': 2.1 })
    expect(r.per100g!.fiber).toBe(4.5)
  })
})

describe('portions', () => {
  const toast: FoodItem = {
    id: 't',
    name: 'Toast',
    logCount: 0,
    lastLogged: '2026-11-05',
    per100g: { calories: 260, protein: 8, carbs: 48, fat: 3 },
    portions: [{ label: 'portion', grams: 37.5 }],
    defaultServing: { label: 'portion', qty: 2, grams: 75 },
  }
  const oil: FoodItem = {
    id: 'o',
    name: 'Olivenöl',
    logCount: 0,
    lastLogged: '2026-11-05',
    per100g: { calories: 884, protein: 0, carbs: 0, fat: 100 },
    portions: [{ label: 'ml', grams: 0.92 }],
  }

  it('lists grams first, then own portions and the default serving', () => {
    expect(portionsFor(toast)).toEqual([GRAMS, { label: 'portion', grams: 37.5 }])
    expect(portionsFor({ defaultServing: { label: 'Scheibe', qty: 2, grams: 50 } })).toEqual([GRAMS, { label: 'Scheibe', grams: 25 }])
    expect(defaultAmount(toast)).toEqual({ amount: 2, portion: { label: 'portion', grams: 37.5 } })
    expect(defaultAmount(oats)).toEqual({ amount: 60, portion: GRAMS }) // default serving in grams
    // The food page opens in grams unless the food was logged in another unit last time
    expect(startAmount(toast, null)).toEqual({ amount: 75, portion: GRAMS })
    expect(startAmount({}, null)).toEqual({ amount: 100, portion: GRAMS })
    const twoSlices = { qty: 2, portion: { label: 'portion', grams: 37.5 } }
    expect(startAmount(toast, twoSlices)).toEqual({ amount: 2, portion: twoSlices.portion })
    // Beside a serving its weight: grams, or ml for a liquid
    expect(amountWeight(toast, 2, { label: 'portion', grams: 37.5 })).toEqual({ value: 75, unit: 'g' })
    expect(amountWeight(toast, 75, GRAMS)).toBeNull()
    const juice = {
      portions: [
        { label: 'ml', grams: 1.04 },
        { label: 'glass', grams: 260 },
      ],
    }
    expect(amountWeight(juice, 1, { label: 'glass', grams: 260 })).toEqual({ value: 250, unit: 'ml' })
    expect(startAmount({ ...juice, defaultServing: { label: 'ml', qty: 250, grams: 260 } }, null)).toEqual({
      amount: 250,
      portion: { label: 'ml', grams: 1.04 },
    })
  })

  it('logs in a unit and shows it as quantity × unit', () => {
    const e = entryFromFood(toast, 2, '2026-11-05', '08:00', 'x', { label: 'portion', grams: 37.5 })
    expect(e).toMatchObject({ servingSize: 'portion', servingQty: 2, servingWeightG: 37.5, calories: 195 })
    expect(formatEntryAmount(e)).toBe('2 serving (75 g)')
    const m = entryFromFood(oil, 9, '2026-11-05', '12:00', 'y', { label: 'ml', grams: 0.92 })
    expect(formatEntryAmount(m)).toBe('9 ml')
    expect(m.fat).toBeCloseTo(8.3, 1)
    expect(formatEntryAmount(entryFromFood(oats, 60, '2026-11-05', '08:00', 'z'))).toBe('60 g')
    expect(portionLabel('serving')).toBe('serving')
  })

  it('switches an entry to another unit, keeping nutrients per gram', () => {
    const e = entryFromFood(toast, 2, '2026-11-05', '08:00', 'x', { label: 'portion', grams: 37.5 })
    const g = setEntryPortion(e, 100, GRAMS)
    expect(g).toMatchObject({ servingSize: 'g', servingQty: 100, servingWeightG: 1, calories: 260 })
    expect(setEntryPortion(g, 3, { label: 'portion', grams: 37.5 }).calories).toBe(293)
  })

  it('scales a quick entry by a factor, always from the same base', () => {
    const base = { name: 'Quick Add', calories: 290, protein: 20, carbs: 30, fat: 10 }
    expect(scaleQuickValues(base, 2)).toEqual({ name: 'Quick Add', calories: 580, protein: 40, carbs: 60, fat: 20 })
    expect(scaleQuickValues(base, 0.5)).toEqual({ name: 'Quick Add', calories: 145, protein: 10, carbs: 15, fat: 5 })
    // Grams keep one decimal, like typed macros; the calories stay exact.
    expect(scaleQuickValues({ ...base, protein: 20, calories: 0.3 }, 1 / 3).protein).toBe(6.7)
    expect(scaleQuickValues(scaleQuickValues(base, 2), 1)).toMatchObject({ calories: 580 }) // applied to its own base
  })
})

describe('food detail helpers', () => {
  const nuts: FoodItem = {
    id: 'n',
    name: 'Nusskernmischung',
    brand: 'Koro',
    logCount: 0,
    lastLogged: '2026-11-06',
    per100g: { calories: 629, protein: 19.1, carbs: 9.7, fat: 56, fiber: 76.9 },
    micros100g: { 'Sugars (g)': 4.9, 'Saturated Fat (g)': 8 },
  }
  it('scales core and micro nutrients to the amount', () => {
    const r = foodAtGrams(nuts, 35)
    expect(r.core).toMatchObject({ calories: 220.2, protein: 6.7, fat: 19.6, carbs: 3.4 })
    expect(r.micros).toEqual({ 'Sugars (g)': 1.715, 'Saturated Fat (g)': 2.8 })
  })
  it('splits calories into macro shares relative to the stated calories (12 / 80 / 6 %)', () => {
    expect(calorieShares({ calories: 220, protein: 6.7, fat: 19.6, carbs: 3.4 })).toEqual({ protein: 12, fat: 80, carbs: 6 })
    expect(calorieShares({ calories: null, protein: 10, fat: 0, carbs: 30 })).toEqual({ protein: 25, fat: 0, carbs: 75 }) // macro-sum fallback
    expect(calorieShares({ calories: 0, protein: 0, fat: 0, carbs: 0 })).toEqual({ protein: 0, fat: 0, carbs: 0 })
  })
})

describe('quick amounts', () => {
  it('round steps for g/ml, portions otherwise', async () => {
    const { quickAmounts } = await import('./foodLog')
    expect(quickAmounts('g')).toEqual([50, 100, 150, 200, 250])
    expect(quickAmounts('ml')).toEqual([50, 100, 150, 200, 250])
    expect(quickAmounts('slice')).toEqual([0.5, 1, 1.5, 2, 3])
  })
})

describe('direct nutrient helpers', () => {
  it('nutrientsForGrams scales per-100 g values to one decimal, keeps null and leaves missing keys out', () => {
    expect(nutrientsForGrams(oats.per100g!, 60)).toEqual({ calories: 223.2, protein: 8.1, carbs: 35.2, fat: 4.2 })
    const n = nutrientsForGrams({ calories: 100, protein: null, carbs: 0, fat: 0, fiber: 3 }, 50)
    expect(n).toEqual({ calories: 50, protein: null, carbs: 0, fat: 0, fiber: 1.5 })
    expect(Object.keys(n)).toEqual(['calories', 'protein', 'carbs', 'fat', 'fiber'])
    expect(nutrientsForGrams({ calories: 100, protein: 10, carbs: 10, fat: 10 }, 33.33).calories).toBe(33.3)
  })

  it('recipeWeight: stored weight, else the ingredients, else the default serving, else 0', () => {
    const ingredients = [
      { foodId: 'a', name: 'A', grams: 200 },
      { foodId: 'b', name: 'B', grams: 150 },
    ]
    const serving = { label: 'Portion', qty: 1, grams: 300 }
    expect(recipeWeight({ recipeWeightG: 500, ingredients, defaultServing: serving })).toBe(500)
    expect(recipeWeight({ ingredients, defaultServing: serving })).toBe(350)
    expect(recipeWeight({ ingredients: [], defaultServing: serving })).toBe(300)
    expect(recipeWeight({})).toBe(0)
    // Current behaviour: a stored weight of 0 is taken as is (no fallback to the ingredients).
    expect(recipeWeight({ recipeWeightG: 0, ingredients })).toBe(0)
  })

  it('scaleMicros scales by a factor and keeps three decimals', () => {
    expect(scaleMicros({ 'Sodium (mg)': 400, 'Vitamin B12 (µg)': 0.45 }, 0.6)).toEqual({ 'Sodium (mg)': 240, 'Vitamin B12 (µg)': 0.27 })
    expect(scaleMicros({ 'Iodine (µg)': 1.23456 }, 1)).toEqual({ 'Iodine (µg)': 1.235 })
    expect(scaleMicros(undefined, 2)).toEqual({})
  })

  it('isGramEditable: entries with a weight, but not Quick Add (any case)', () => {
    const e = entryFromFood(skyr, 150, '2026-11-04', '12:00', 'g1')
    expect(isGramEditable(e)).toBe(true)
    expect(isGramEditable({ ...e, foodName: 'QUICK ADD' })).toBe(false)
    expect(isGramEditable(quickAddEntry({ calories: 300 }, '2026-11-04', '12:00', 'g2'))).toBe(false)
  })

  it('logsByDate groups by date and keeps the order', () => {
    const a = quickAddEntry({ calories: 100 }, '2026-11-04', '08:00', 'a')
    const b = quickAddEntry({ calories: 200 }, '2026-11-05', '08:00', 'b')
    const c = quickAddEntry({ calories: 300 }, '2026-11-04', '07:00', 'c')
    const m = logsByDate([a, b, c])
    expect([...m.keys()]).toEqual(['2026-11-04', '2026-11-05'])
    expect(m.get('2026-11-04')?.map((e) => e.id)).toEqual(['a', 'c'])
    expect(m.get('2026-11-05')?.map((e) => e.id)).toEqual(['b'])
    expect(logsByDate([]).size).toBe(0)
  })

  it('updateLog replaces one entry and recomputes the old and the new day', () => {
    const d = addLogs(base(), [entryFromFood(oats, 100, '2026-11-04', '08:00', 'u1'), entryFromFood(skyr, 200, '2026-11-04', '12:00', 'u2')], 1)
    expect(d.days['2026-11-04'].calories).toBe(498)

    const moved = updateLog(d, 'u2', (e) => ({ ...e, date: '2026-11-05' }), 5)
    expect(moved.updatedAt).toBe(5)
    expect(moved.foodLogs.map((e) => [e.id, e.date])).toEqual([
      ['u1', '2026-11-04'],
      ['u2', '2026-11-05'],
    ])
    expect(moved.days['2026-11-04']).toMatchObject({ calories: 372, protein: 13.5, carbs: 58.7, fat: 7 })
    expect(moved.days['2026-11-05']).toMatchObject({ calories: 126, protein: 22, carbs: 8, fat: 0.4, isPartial: true })

    expect(updateLog(d, 'nope', (e) => e, 9)).toBe(d)
  })
})

describe('hourOf', () => {
  it('reads the hour; no time (null, undefined, empty) counts as noon', () => {
    expect(hourOf('08:30')).toBe(8)
    expect(hourOf('23:59')).toBe(23)
    expect(hourOf(null)).toBe(12)
    expect(hourOf(undefined)).toBe(12)
    expect(hourOf('')).toBe(12)
  })
})

describe('plate lines', () => {
  const serving = { label: 'serving', grams: 37.5 }
  const qv = (calories: number, protein = 0, carbs = 0, fat = 0) => ({ name: 'Lunch', calories, protein, carbs, fat })
  const line = (amount: string, portion = GRAMS) => ({ food: skyr, amount, portion })
  const quickLine = (q: ReturnType<typeof qv>) => ({ amount: '1', portion: { label: 'serving', grams: 0 }, quick: q })

  it('plateGrams: amount as typed × unit weight, calculations count, unreadable amounts are 0', () => {
    expect(plateGrams(line('2', serving))).toBe(75)
    expect(plateGrams(line('150 ÷ 2'))).toBe(75)
    expect(plateGrams(line(''))).toBe(0)
    expect(plateGrams(line('abc'))).toBe(0)
  })

  it('itemNutrients and plateNutrients: foods scale per 100 g, quick entries count as typed', () => {
    expect(itemNutrients(line('200'))).toEqual({ calories: 126, protein: 22, carbs: 8, fat: 0.4 })
    expect(itemNutrients(quickLine(qv(300, 10, 20, 5)))).toEqual({ calories: 300, protein: 10, carbs: 20, fat: 5 })
    expect(plateNutrients([line('200'), quickLine(qv(300, 10, 20, 5))])).toEqual({ calories: 426, protein: 32, carbs: 28, fat: 5.4 })
    expect(plateNutrients([])).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0 })
  })

  it('itemValid: a quick entry needs calories or macros, a food an amount above zero', () => {
    expect(itemValid(quickLine(qv(0)))).toBe(false)
    expect(itemValid(quickLine(qv(0, 1)))).toBe(true)
    expect(itemValid(quickLine(qv(5)))).toBe(true)
    expect(itemValid(line('0'))).toBe(false)
    expect(itemValid(line(''))).toBe(false)
    expect(itemValid(line('50'))).toBe(true)
  })

  it('plateEntry: a food becomes its entry in the chosen unit, a quick entry a quick add', () => {
    expect(plateEntry(line('2', serving), '2026-11-04', '12:00', 'p1')).toEqual(entryFromFood(skyr, 2, '2026-11-04', '12:00', 'p1', serving))
    expect(plateEntry(quickLine(qv(300, 10, 20, 5)), '2026-11-04', '12:00', 'p2')).toEqual(quickAddEntry(qv(300, 10, 20, 5), '2026-11-04', '12:00', 'p2'))
    // Today an unreadable amount is passed through as null (callers check itemValid first).
    expect(plateEntry(line('abc'), '2026-11-04', '12:00', 'p3')).toMatchObject({ servingQty: null, calories: 0 })
  })
})

describe('food forms', () => {
  afterEach(() => setEnergyUnit('kcal'))

  it('prefillFromEntry: an entry with a weight gives values per 100 g and its unit', () => {
    const cup = { label: 'cup', grams: 150 }
    expect(prefillFromEntry(entryFromFood(skyr, 2, '2026-11-04', '08:00', 'x', cup))).toEqual({
      name: 'Skyr Natur',
      per100g: { calories: 63, protein: 11, carbs: 4, fat: 0.2 },
      portions: [cup],
    })
    expect(prefillFromEntry(entryFromFood(skyr, 200, '2026-11-04', '08:00', 'x')).portions).toEqual([])
  })

  it('prefillFromEntry: a quick add keeps its values, gets no name and one unit "serving = 100 g"', () => {
    expect(prefillFromEntry(quickAddEntry({ calories: 250, protein: 10 }, '2026-11-04', '08:00', 'q'))).toEqual({
      name: '',
      per100g: { calories: 250, protein: 10, carbs: 0, fat: 0 },
      portions: [{ label: 'serving', grams: 100 }],
    })
  })

  it('unitText: grams stay "g", serving names are translated, other units as they are', () => {
    expect(unitText('g')).toBe('g')
    expect(unitText('ml')).toBe('ml')
    expect(unitText('Portion')).toBe(portionLabel('Portion'))
    expect(unitText('slice')).toBe('slice')
  })

  it('convertAmount keeps the weight, whole numbers for g and ml, one decimal otherwise', () => {
    const serving = { label: 'serving', grams: 37.5 }
    expect(convertAmount('2', serving, GRAMS)).toBe('75')
    expect(convertAmount('75', GRAMS, serving)).toBe('2')
    expect(convertAmount('100', GRAMS, { label: 'slice', grams: 30 })).toBe('3.3')
    expect(convertAmount('1', { label: 'cup', grams: 250 }, { label: 'ml', grams: 1.03 })).toBe('243')
    // Nothing to convert: 100 g, or one unit.
    expect(convertAmount('0', serving, GRAMS)).toBe('100')
    expect(convertAmount('', GRAMS, serving)).toBe('1')
  })

  it('caloriesFromInput: typed energy wins (kcal or kJ), else 4P + 4C + 9F', () => {
    expect(caloriesFromInput(null, 10, 20, 5)).toBe(165)
    expect(caloriesFromInput(500.4, 10, 20, 5)).toBe(500)
    expect(caloriesFromInput(500.4, 10, 20, 5, { round: false })).toBe(500.4)
    expect(caloriesFromInput(0, 10, 20, 5)).toBe(0)
    setEnergyUnit('kJ')
    expect(caloriesFromInput(1000, 0, 0, 0)).toBe(239)
    expect(caloriesFromInput(1000, 0, 0, 0, { round: false })).toBeCloseTo(239.006, 3)
    expect(caloriesFromInput(null, 10, 20, 5)).toBe(165)
  })

  it('restoreItems: ingredients in their saved unit, else in grams; deleted foods are reported', () => {
    const skyrCup: FoodItem = { ...skyr, portions: [{ label: 'cup', grams: 150 }] }
    const recipe: FoodItem = {
      id: 'r',
      name: 'Bowl',
      source: 'recipe',
      logCount: 0,
      lastLogged: '2026-11-01',
      ingredients: [
        { foodId: 'f-skyr', name: 'Skyr Natur', grams: 150, qty: 1, unit: 'cup' },
        { foodId: 'f-oats', name: 'Haferflocken', grams: 33.333 },
        { foodId: 'gone', name: 'Gone', grams: 10 },
        { foodId: 'f-oats', name: 'Haferflocken', grams: 50, qty: 2, unit: 'scoop' },
      ],
    }
    let k = 0
    const { items, missing } = restoreItems(recipe, [oats, skyrCup], () => `k${++k}`)
    expect(items).toEqual([
      { key: 'k1', food: skyrCup, amount: '1', portion: { label: 'cup', grams: 150 } },
      { key: 'k2', food: oats, amount: '33.3', portion: GRAMS },
      { key: 'k3', food: oats, amount: '50', portion: GRAMS },
    ])
    expect(missing).toEqual(['Gone'])
    expect(restoreItems(undefined, [oats], () => 'x')).toEqual({ items: [], missing: [] })
  })
})

describe('lastAmount ("As last time")', () => {
  const food = { id: 'f1', name: 'Oats', portions: [{ label: 'cup', grams: 80 }] }
  const log = (date: string, time: string | null, qty: number | null, size: string | null, extra: object = {}) => ({
    foodId: 'f1',
    foodName: 'Oats',
    date,
    time,
    servingQty: qty,
    servingSize: size,
    ...extra,
  })
  it('takes the latest entry by date, then time, matched by id or name', () => {
    const logs = [
      log('2026-11-01', '08:00', 2, 'cup'),
      log('2026-11-02', '07:00', 50, 'g'),
      log('2026-11-02', '09:00', 1.5, 'cup'),
      log('2026-11-03', '07:00', 999, 'g', { foodId: 'other', foodName: 'Other' }),
    ]
    expect(lastAmount(logs, food)).toEqual({ qty: 1.5, portion: { label: 'cup', grams: 80 } })
    // Same name, other id still counts; a missing time sorts first.
    expect(lastAmount([log('2026-11-04', null, 30, null, { foodId: 'x' }), ...logs], food)).toEqual({ qty: 30, portion: GRAMS })
  })
  it('is null without an entry, without an amount or with an unknown unit', () => {
    expect(lastAmount([], food)).toBeNull()
    expect(lastAmount([log('2026-11-01', '08:00', 0, 'cup')], food)).toBeNull()
    expect(lastAmount([log('2026-11-01', '08:00', 2, 'bowl')], food)).toBeNull()
  })
})

describe('food editor units', () => {
  it('drops "g", empty and weightless rows, trims labels and adds ml for liquids', () => {
    const units = [
      { label: ' slice ', grams: '30' },
      { label: 'g', grams: '1' },
      { label: '', grams: '20' },
      { label: 'cup', grams: '' },
      { label: 'bar', grams: '12,5' },
    ]
    expect(editorPortions(units, false, '1')).toEqual([
      { label: 'slice', grams: 30 },
      { label: 'bar', grams: 12.5 },
    ])
    expect(editorPortions([], true, '1.03')).toEqual([{ label: 'ml', grams: 1.03 }])
    expect(editorPortions([], true, '0')).toEqual([])
  })
  it('defaults to one of the first unit, 250 ml for liquids, otherwise 100 g', () => {
    expect(defaultServingFor([{ label: 'slice', grams: 30 }])).toEqual({ label: 'slice', qty: 1, grams: 30 })
    expect(defaultServingFor([{ label: 'ml', grams: 1.03 }])).toEqual({ label: 'ml', qty: 250, grams: 257.5 })
    expect(defaultServingFor([])).toEqual({ label: 'g', qty: 100, grams: 100 })
  })
  it('an edited food keeps its serving while the unit is there', () => {
    const slice = { label: 'slice', grams: 30 }
    const cup = { label: 'cup', grams: 200 }
    const two = { portions: [cup, slice], defaultServing: { label: 'slice', qty: 2, grams: 60 } }
    expect(defaultServingFor([cup, slice], two)).toEqual({ label: 'slice', qty: 2, grams: 60 })
    expect(defaultServingFor([cup, { label: 'slice', grams: 35 }], two)).toEqual({ label: 'slice', qty: 2, grams: 70 })
    expect(defaultServingFor([cup], two)).toEqual({ label: 'cup', qty: 1, grams: 200 }) // unit removed
    const oats80 = { defaultServing: { label: 'g', qty: 80, grams: 80 } }
    expect(defaultServingFor([], oats80)).toEqual(oats80.defaultServing)
    // 100 g is only what a food without units starts with: the first unit added becomes the serving.
    expect(defaultServingFor([slice], { defaultServing: { label: 'g', qty: 100, grams: 100 } })).toEqual({ label: 'slice', qty: 1, grams: 30 })
  })
})

describe('usage counts match the catalog food by id, then by normalised name', () => {
  // Imported entries carry only a name.
  const imported = (foodName: string) => ({ ...entryFromFood(oats, 60, '2026-11-04', '08:00', id()), foodId: undefined, foodName })

  it('counts an entry whose name differs only in case, accents or spaces', () => {
    const d = addLogs(base(), [imported('haferflocken '), imported('  SKYR   natur'), imported('Hâferflocken')], 1)
    expect(d.foods.find((f) => f.id === 'f-oats')!.logCount).toBe(12)
    expect(d.foods.find((f) => f.id === 'f-skyr')!.logCount).toBe(31)
  })

  it('a quick add is never counted on the quick-add pseudo food by name', () => {
    const d = addLogs(base(), [imported('quick add'), quickAddEntry({ calories: 100 }, '2026-11-04', '08:00', id())], 1)
    expect(d.foods.find((f) => f.id === 'f-q')!.logCount).toBe(99)
  })
})

describe('findFoodFor and foodMatcher', () => {
  it('id first, then the first non-quick-add food with the same name; both lookups agree', () => {
    const twin = { ...oats, id: 'twin' }
    const catalog = [{ ...quick, name: 'Haferflocken' }, twin, oats, skyr]
    const cases = [
      { foodId: 'f-oats', foodName: 'Skyr Natur' },
      { foodId: 'gone', foodName: ' haferflocken' },
      { foodName: 'skyr  natur' },
      { foodName: 'Unknown' },
    ]
    const match = foodMatcher(catalog)
    expect(cases.map((e) => findFoodFor(e, catalog)?.id)).toEqual(['f-oats', 'twin', 'f-skyr', undefined])
    expect(cases.map((e) => match(e)?.id)).toEqual(['f-oats', 'twin', 'f-skyr', undefined])
  })
})
