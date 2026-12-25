import { describe, expect, it } from 'vitest'
import { amountThatFits, fittingFoods, openMacro } from './fits'
import type { FoodItem } from './types'

const targets = { kcal: 2400, proteinG: 180, fatG: 70, carbsG: 250 }
const rest = { kcal: 600, protein: 60, fat: 10, carbs: 40 }

const food = (name: string, per100g: { calories: number; protein: number; fat: number; carbs: number }, extra: Partial<FoodItem> = {}): FoodItem => ({
  id: name,
  name,
  logCount: 0,
  lastLogged: '2026-12-01',
  per100g: { ...per100g },
  ...extra,
})

const quark = food('Quark', { calories: 67, protein: 12, fat: 0.3, carbs: 4 })
const oil = food('Oil', { calories: 884, protein: 0, fat: 100, carbs: 0 })
const rice = food('Rice', { calories: 350, protein: 7, fat: 1, carbs: 77 })

describe('openMacro', () => {
  it('names the macro with the largest relative gap, or none', () => {
    // 60/180 protein = 0.33, 40/250 carbs = 0.16, 10/70 fat = 0.14 → protein.
    expect(openMacro(rest, targets)).toBe('protein')
    expect(openMacro({ kcal: 600, protein: 60, fat: 40, carbs: 40 }, targets)).toBe('fat')
    // Everything eaten but calories left: nothing is open.
    expect(openMacro({ kcal: 300, protein: 2, fat: 1, carbs: 5 }, targets)).toBeNull()
  })
})

describe('amountThatFits', () => {
  it('fills the open macro, but never more calories than are left', () => {
    // 60 g protein at 12 g/100 g would be 500 g quark, but a suggestion stays at the usual 100 g.
    expect(amountThatFits(quark, rest, 'protein')).toMatchObject({ qty: 100, grams: 100 })
    // 6 g protein left need only 50 g.
    expect(amountThatFits(quark, { ...rest, protein: 6 }, 'protein')).toMatchObject({ grams: 50 })
    // 175 kcal left allow only 50 g of rice.
    expect(amountThatFits(rice, { ...rest, kcal: 175 }, 'protein')).toMatchObject({ grams: 50 })
  })

  it('refuses what it cannot suggest', () => {
    expect(amountThatFits(oil, rest, 'protein')).toBeNull() // no protein at all
    expect(amountThatFits(food('Air', { calories: 0, protein: 0, fat: 0, carbs: 0 }), rest, null)).toBeNull()
    expect(amountThatFits(quark, { ...rest, protein: -5 }, 'protein')).toBeNull() // nothing left to fill
    // 60 g protein from a 90 % protein powder is 67 g, but the calories left allow only 1.4 g → too little.
    expect(amountThatFits(food('Trace', { calories: 44000, protein: 90, fat: 0, carbs: 0 }), rest, 'protein')).toBeNull()
  })

  it('rounds down where rounding up would go over the calories left', () => {
    const pizza = food(
      'Pizza',
      { calories: 250, protein: 10, fat: 10, carbs: 30 },
      { defaultServing: { label: 'piece', qty: 1, grams: 400 }, portions: [{ label: 'piece', grams: 400 }] },
    )
    expect(amountThatFits(pizza, { ...rest, kcal: 750 }, null)).toMatchObject({ qty: 0.5, core: { calories: 500 } })
    expect(amountThatFits(pizza, { ...rest, kcal: 250 }, null)).toBeNull()
    expect(amountThatFits(pizza, { ...rest, kcal: 1000 }, null)).toMatchObject({ qty: 1 })
  })

  it('counts in the food’s own unit, in halves', () => {
    const egg = food(
      'Egg',
      { calories: 140, protein: 12, fat: 10, carbs: 1 },
      { defaultServing: { label: 'egg', qty: 1, grams: 60 }, portions: [{ label: 'egg', grams: 60 }] },
    )
    const fit = amountThatFits(egg, rest, 'protein')!
    expect(fit.portion.label).toBe('egg')
    expect(fit.qty % 0.5).toBe(0)
    expect(fit.core.calories).toBeCloseTo((fit.grams * 140) / 100, 4)
  })
})

describe('fittingFoods', () => {
  it('puts the food that carries the open macro with the fewest calories first', () => {
    const { macro, fits } = fittingFoods([rice, quark, oil], rest, targets)
    expect(macro).toBe('protein')
    expect(fits.map((f) => f.food.name)).toEqual(['Quark', 'Rice'])
  })

  it('puts a food you have eaten before ahead of one you never logged', () => {
    const importedPowder = food('Powder', { calories: 380, protein: 80, fat: 3, carbs: 8 })
    const eatenQuark = { ...quark, logCount: 4 }
    expect(fittingFoods([importedPowder, eatenQuark], rest, targets).fits.map((f) => f.food.name)).toEqual(['Quark', 'Powder'])
  })

  it('weighs habit against fit: a staple beats a rarely used powder, but not without the macro', () => {
    const powder = food('Powder', { calories: 380, protein: 80, fat: 3, carbs: 8 }, { logCount: 5 })
    const staple = { ...quark, logCount: 60 }
    const dailyRice = { ...rice, logCount: 300 }
    expect(fittingFoods([powder, dailyRice, staple], rest, targets).fits.map((f) => f.food.name)).toEqual(['Quark', 'Powder', 'Rice'])
  })

  it('without an open macro the most logged food comes first, and the plate is left out', () => {
    const flat = { kcal: 300, protein: 2, fat: 1, carbs: 5 }
    const often = food('Often', { calories: 200, protein: 5, fat: 5, carbs: 20 }, { logCount: 9 })
    const { macro, fits } = fittingFoods([rice, often], flat, targets)
    expect(macro).toBeNull()
    expect(fits.map((f) => f.food.name)).toEqual(['Often', 'Rice'])
    expect(fittingFoods([rice, often], flat, targets, { skipIds: ['Often'] }).fits.map((f) => f.food.name)).toEqual(['Rice'])
  })

  it('skips quick entries and keeps to the limit', () => {
    const quick = food('Quick', { calories: 100, protein: 20, fat: 0, carbs: 0 }, { isQuickAdd: true })
    expect(fittingFoods([quick], rest, targets).fits).toEqual([])
    expect(
      fittingFoods([quark, rice, ...[1, 2, 3].map((i) => food(`F${i}`, { calories: 100, protein: 10, fat: 1, carbs: 5 }))], rest, targets, { limit: 2 }).fits,
    ).toHaveLength(2)
  })
})
