import { describe, expect, it } from 'vitest'
import { entryFromFood, GRAMS, quickAddEntry } from './foodLog'
import { sameHourYesterday, suggestFoods } from './suggestions'
import type { FoodItem } from './types'

const food = (id: string, name: string, extra: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name,
  logCount: 1,
  lastLogged: '2026-11-01',
  per100g: { calories: 100, protein: 10, carbs: 10, fat: 1 },
  ...extra,
})
const oats = food('oats', 'Oats')
const milk = food('milk', 'Milk', { portions: [{ label: 'ml', grams: 1.03 }] })
const pasta = food('pasta', 'Pasta')
const catalog = [oats, milk, pasta]
const at = (f: FoodItem, date: string, time: string, qty = 100, portion = GRAMS, id = `${f.id}-${date}-${time}`) =>
  entryFromFood(f, qty, date, time, id, portion)

describe('suggestions for the current hour', () => {
  const logs = [
    at(oats, '2026-11-04', '08:00', 80),
    at(oats, '2026-11-03', '07:00', 70),
    at(oats, '2026-11-02', '08:00', 60),
    at(oats, '2026-11-04', '08:30', 20, GRAMS, 'oats-second-portion'), // same day counts once; latest amount wins
    at(milk, '2026-10-10', '09:00', 250, { label: 'ml', grams: 1.03 }), // older → lower weight
    at(pasta, '2026-11-04', '19:00'), // other time of day
    at(oats, '2026-11-05', '08:00', 999), // the day itself is not history
    quickAddEntry({ name: 'Coffee', calories: 5, protein: 0, carbs: 0, fat: 0 }, '2026-11-04', '08:00', 'q'),
  ]

  it('ranks foods eaten around this hour on recent days, with the usual amount', () => {
    const s = suggestFoods(logs, catalog, 8, '2026-11-05')
    expect(s.map((x) => [x.food.id, x.days])).toEqual([
      ['oats', 3],
      ['milk', 1],
    ])
    expect(s[0]).toMatchObject({ qty: 20 }) // the most recent entry at that time
    expect(s[1]).toMatchObject({ qty: 250, portion: { label: 'ml', grams: 1.03 } })
    expect(s[0].score).toBeGreaterThan(s[1].score)
  })

  it('respects window, history length, exclusions and limit', () => {
    expect(suggestFoods(logs, catalog, 19, '2026-11-05').map((x) => x.food.id)).toEqual(['pasta'])
    expect(suggestFoods(logs, catalog, 8, '2026-11-05', { days: 7 }).map((x) => x.food.id)).toEqual(['oats'])
    expect(suggestFoods(logs, catalog, 8, '2026-11-05', { exclude: new Set(['oats']) }).map((x) => x.food.id)).toEqual(['milk'])
    expect(suggestFoods(logs, catalog, 8, '2026-11-05', { limit: 1 })).toHaveLength(1)
    expect(suggestFoods(logs, [milk], 8, '2026-11-05').map((x) => x.food.id)).toEqual(['milk']) // deleted foods drop out
  })

  it('finds yesterday’s entries at the same hour', () => {
    expect(sameHourYesterday(logs, '2026-11-05', 8).map((e) => e.id)).toEqual(['oats-2026-11-04-08:00', 'oats-second-portion', 'q'])
  })
})

describe('usual meal at an hour', () => {
  it("prefers yesterday's entries when the hour is a habit, with other foods as alternatives", async () => {
    const { usualMealAt } = await import('./suggestions')
    const logs = [
      at(oats, '2026-11-05', '08:00', 80, GRAMS, 'y1'),
      at(milk, '2026-11-05', '08:10', 250, { label: 'ml', grams: 1.03 }, 'y2'),
      at(oats, '2026-11-04', '08:00', 80),
      at(pasta, '2026-11-03', '08:00', 100),
      at(pasta, '2026-11-02', '08:00', 100),
    ]
    const m = usualMealAt(logs, catalog, '2026-11-06', 8)!
    expect(m.source).toBe('yesterday')
    expect(m.copyIds).toEqual(['y1', 'y2'])
    expect(m.names).toEqual(['Oats', 'Milk'])
    expect(m.days).toBe(4)
    expect(m.window).toBe(7)
    expect(m.alternatives.map((s) => s.food.id)).toEqual(['pasta'])
  })

  it('falls back to the usual food, and gives nothing for a used hour or without a habit', async () => {
    const { usualMealAt } = await import('./suggestions')
    const logs = [at(oats, '2026-11-04', '07:00', 70), at(oats, '2026-11-03', '07:00', 60)]
    const m = usualMealAt(logs, catalog, '2026-11-06', 7)!
    expect(m.source).toBe('foods')
    expect(m.foods[0]).toMatchObject({ qty: 70 })
    expect([m.days, m.window]).toEqual([2, 28]) // counted over the suggestion window, and says so
    expect(m.totals.calories).toBe(70)
    expect(usualMealAt([...logs, at(pasta, '2026-11-06', '07:30')], catalog, '2026-11-06', 7)).toBeNull()
    expect(usualMealAt([at(oats, '2026-11-04', '07:00')], catalog, '2026-11-06', 7)).toBeNull() // once is no habit
  })
})

describe('usual meal alternatives', () => {
  it('skip foods already in the meal, also for imported entries without a food id', async () => {
    const { usualMealAt } = await import('./suggestions')
    const imported = (date: string, id: string) => ({ ...at(oats, date, '08:00', 80, GRAMS, id), foodId: undefined })
    const logs = [imported('2026-11-05', 'i1'), imported('2026-11-04', 'i2'), at(pasta, '2026-11-03', '08:00')]
    const m = usualMealAt(logs, catalog, '2026-11-06', 8)!
    expect(m.source).toBe('yesterday')
    expect(m.alternatives.map((s) => s.food.id)).toEqual(['pasta'])
  })
})
