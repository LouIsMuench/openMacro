import { describe, expect, it } from 'vitest'
import { chipQuestion, quickChips, restOf } from './quick'

const targets = { kcal: 2400, proteinG: 180, fatG: 70, carbsG: 250 }

describe('restOf', () => {
  it('targets minus eaten, per value; over the target it is negative', () => {
    expect(restOf(targets, { calories: 900, protein: 200, fat: 30.5, carbs: 0 })).toEqual({ kcal: 1500, protein: -20, fat: 39.5, carbs: 250 })
  })
})

describe('quickChips', () => {
  it('rest of the day first, open macros by the largest relative gap, snack last, concrete numbers', () => {
    // protein 60/180 = 0.33, carbs 160/250 = 0.64, fat 10/70 = 0.14
    const chips = quickChips({ kcal: 1500, protein: 60, fat: 10, carbs: 160 }, targets)
    expect(chips).toEqual([{ kind: 'day' }, { kind: 'carbs', g: 160 }, { kind: 'protein', g: 60 }, { kind: 'fat', g: 10 }, { kind: 'snack', kcal: 300 }])
  })
  it('hides finished macros and the day chip below 400 kcal', () => {
    const chips = quickChips({ kcal: 240, protein: 4, fat: -5, carbs: 30 }, targets)
    expect(chips).toEqual([
      { kind: 'carbs', g: 30 },
      { kind: 'snack', kcal: 240 },
    ])
  })
  it('a macro with a tiny share of its target is not open', () => {
    expect(quickChips({ kcal: 450, protein: 12, fat: 7, carbs: 22 }, targets).map((c) => c.kind)).toEqual(['day', 'snack'])
  })
  it('nothing left → no chips; under 100 kcal no snack', () => {
    expect(quickChips({ kcal: -200, protein: 0, fat: 0, carbs: 0 }, targets)).toEqual([])
    expect(quickChips({ kcal: 60, protein: 0, fat: 0, carbs: 0 }, targets)).toEqual([])
  })
  it('the snack is about the rest, rounded to 10 and never above 300', () => {
    expect(quickChips({ kcal: 147, protein: 0, fat: 0, carbs: 0 }, targets)).toEqual([{ kind: 'snack', kcal: 150 }])
    expect(quickChips({ kcal: 900, protein: 0, fat: 0, carbs: 0 }, targets).at(-1)).toEqual({ kind: 'snack', kcal: 300 })
  })
  it('questions carry the numbers in fixed English', () => {
    expect(chipQuestion({ kind: 'protein', g: 40 })).toBe('About 40 g more protein')
    expect(chipQuestion({ kind: 'carbs', g: 80 })).toBe('Fill the remaining carbs (about 80 g)')
    expect(chipQuestion({ kind: 'snack', kcal: 200 })).toBe('A snack of about 200 kcal')
    expect(chipQuestion({ kind: 'day' })).toBe('Plan the rest of the day')
  })
})
