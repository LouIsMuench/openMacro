import { describe, expect, it } from 'vitest'
import { amountForTarget, nutrientAtGrams } from './amountByNutrient'

// Milk 1.5 %: per 100 ml 46 kcal, 3.5 g protein, 1.5 g fat, 4.7 g carbs
const milk = { calories: 46, protein: 3.5, fat: 1.5, carbs: 4.7 }

describe('amountForTarget', () => {
  it('finds the grams that give a macro target', () => {
    expect(amountForTarget(milk, 'fat', 3, 1, true)).toBe(200)
    expect(amountForTarget(milk, 'protein', 7, 1, true)).toBe(200)
  })

  it('finds the grams that give an energy target', () => {
    expect(amountForTarget(milk, 'calories', 92, 1, true)).toBe(200)
  })

  it('works in other units (servings of 250 ml, one decimal)', () => {
    expect(amountForTarget(milk, 'protein', 7, 250, false)).toBe(0.8)
    expect(amountForTarget(milk, 'calories', 230, 250, false)).toBe(2)
  })

  it('returns null when the food has none of the nutrient or the input is invalid', () => {
    expect(amountForTarget({ ...milk, fat: 0 }, 'fat', 3, 1, true)).toBeNull()
    expect(amountForTarget(undefined, 'fat', 3, 1, true)).toBeNull()
    expect(amountForTarget(milk, 'fat', -1, 1, true)).toBeNull()
    expect(amountForTarget(milk, 'fat', Number.NaN, 1, true)).toBeNull()
    expect(amountForTarget(milk, 'fat', 3, 0, true)).toBeNull()
  })

  it('a target of 0 gives an amount of 0', () => {
    expect(amountForTarget(milk, 'carbs', 0, 1, true)).toBe(0)
  })
})

describe('nutrientAtGrams', () => {
  it('scales the value per 100 g', () => {
    expect(nutrientAtGrams(milk, 'protein', 200)).toBe(7)
    expect(nutrientAtGrams({}, 'protein', 200)).toBeNull()
  })
})
