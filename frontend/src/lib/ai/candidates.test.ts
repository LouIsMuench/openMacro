import { describe, expect, it } from 'vitest'
import type { FoodItem, FoodLogEntry, SavedMeal } from '../types'
import { buildCandidates } from './candidates'
import { buildSuggestPrompt } from './prompts'

const food = (id: string, logCount: number, extra: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name: id,
  logCount,
  lastLogged: '2026-01-01',
  per100g: { calories: 123.45, protein: 10.06, carbs: 20, fat: 3 },
  ...extra,
})
const log = (foodId: string, date: string) => ({ id: `${foodId}${date}`, foodId, date }) as FoodLogEntry

describe('buildCandidates', () => {
  it('scores by logCount (capped), favourite, recent use and saved meals; leaves out quick entries and foods without nutrition', () => {
    const foods = [
      food('often', 200), // 50
      food('fav', 10, { favorite: true }), // 30
      food('recent', 5), // 25
      food('meal', 18), // 28
      food('old', 22), // 22 — logged 40 days ago does not count
      food('qa', 99, { isQuickAdd: true }),
      food('none', 99, { per100g: undefined }),
    ]
    const meals = [
      { id: 'm', name: 'M', items: [{ foodId: 'meal', name: 'meal', qty: 1, unit: 'g', unitGrams: 1 }], logCount: 1, lastLogged: null },
    ] as SavedMeal[]
    const logs = [log('recent', '2026-11-01'), log('old', '2026-10-01')]
    const c = buildCandidates(foods, meals, logs, '2026-11-12')
    // The five chosen by score, returned (and sent) in name order.
    expect(c.map((x) => x.id)).toEqual(['fav', 'meal', 'often', 'old', 'recent'])
    expect(buildCandidates(foods, meals, logs, '2026-11-12', { limit: 2 }).map((x) => x.id)).toEqual(['fav', 'often'])
  })

  it('fills places with foods named in the question first, then foods rich in the focus macro, then by usage', () => {
    const per = (calories: number, protein: number, fat: number, carbs: number) => ({ per100g: { calories, protein, fat, carbs } })
    const foods = [
      food('Toast', 90, per(260, 9, 3, 48)),
      food('Butter', 80, per(740, 1, 82, 1)),
      food('Skyr Natur', 1, per(63, 11, 0.2, 4)),
      food('Hähnchenbrust', 2, per(110, 23, 2, 0)),
      food('Apfel', 70, per(52, 0.3, 0.2, 14)),
    ]
    // Question word "skyr" (short words like "mit" are ignored), then the best protein shares.
    const c = buildCandidates(foods, [], [], '2026-11-12', { question: 'Was mit Skyr?', macro: 'protein', limit: 3 })
    expect(c.map((x) => x.id)).toEqual(['Hähnchenbrust', 'Skyr Natur', 'Toast'])
    // Without focus: usage only.
    expect(buildCandidates(foods, [], [], '2026-11-12', { limit: 3 }).map((x) => x.id)).toEqual(['Apfel', 'Butter', 'Toast'])
    // Umlauts and case do not matter; a word shorter than four letters never matches.
    expect(buildCandidates(foods, [], [], '2026-11-12', { question: 'HAHNCHENBRUST', limit: 1 }).map((x) => x.id)).toEqual(['Hähnchenbrust'])
    expect(buildCandidates(foods, [], [], '2026-11-12', { question: 'mit', limit: 1 }).map((x) => x.id)).toEqual(['Apfel'])
  })

  it('sends name, per 100 g rounded to one decimal and the usual amount only', () => {
    const [c] = buildCandidates([food('oats', 5, { defaultServing: { label: 'g', qty: 80, grams: 80 } })], [], [], '2026-11-12')
    expect(c).toEqual({ id: 'oats', name: 'oats', per100g: { kcal: 123.5, p: 10.1, f: 3, c: 20 }, usual: { qty: 80, unit: 'g', grams: 80 } })
  })

  it('the prompt carries the question, four remaining values and the list; "other suggestions" names the shown ones', () => {
    const c = buildCandidates([food('oats', 5)], [], [], '2026-11-12')
    const a = buildSuggestPrompt('Rest of the day', { kcal: 936.4, protein: 21, fat: 16, carbs: 208 }, c, ['Porridge'])
    expect(a.text).toContain('Remaining today: 936 kcal, protein 21 g, fat 16 g, carbs 208 g.')
    expect(a.text).toContain('"id":"oats"')
    expect(a.text).toContain('Do not suggest these again: Porridge')
    expect(a).toEqual(buildSuggestPrompt('Rest of the day', { kcal: 936.4, protein: 21, fat: 16, carbs: 208 }, c, ['Porridge']))
  })
})
