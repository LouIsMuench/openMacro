import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { hasLoggedCalories, isoWeekNumber, weekSummary } from './weekSummary'

const MON = '2026-11-09'
const week = Array.from({ length: 7 }, (_, i) => addDays(MON, i))
const T = { kcal: 2000, proteinG: 150, fatG: 70, carbsG: 200 }
const flat = () => T

describe('weekSummary', () => {
  it('current week with gaps: sums up to today, averages over logged days', () => {
    const days = {
      '2026-11-09': { calories: 1800, protein: 140, fat: 60, carbs: 190 },
      // Tuesday not logged
      '2026-11-11': { calories: 2200, protein: 160, fat: 80, carbs: 210 },
      '2026-11-13': { calories: 999, protein: 1, fat: 1, carbs: 1 }, // future: ignored in sums
    }
    const s = weekSummary(week, days, flat, '2026-11-11')
    expect(s.days).toHaveLength(7)
    expect(s.isCurrentWeek).toBe(true)
    expect(s.days[2].isToday).toBe(true)
    expect(s.days[1].hasData).toBe(false)
    expect(s.days[1].eaten.calories).toBe(0)
    expect(s.days[4].isFuture).toBe(true)
    expect(s.eaten).toEqual({ calories: 4000, protein: 300, fat: 140, carbs: 400 })
    expect(s.loggedDays).toBe(2)
    expect(s.average).toEqual({ calories: 2000, protein: 150, fat: 70, carbs: 200 })
    expect(s.target).toEqual({ calories: 14000, protein: 1050, fat: 490, carbs: 1400 })
  })

  it('week entirely in the future: nothing eaten, no average', () => {
    const s = weekSummary(week, { '2026-11-10': { calories: 500 } }, flat, '2026-11-01')
    expect(s.isCurrentWeek).toBe(false)
    expect(s.days.every((d) => d.isFuture)).toBe(true)
    expect(s.eaten).toEqual({ calories: 0, protein: 0, fat: 0, carbs: 0 })
    expect(s.average).toBeNull()
    expect(s.loggedDays).toBe(0)
  })

  it('a day over target keeps its ratio above 1', () => {
    const s = weekSummary(week, { '2026-11-09': { calories: 2600, protein: 150, fat: 91, carbs: 0 } }, flat, '2026-11-15')
    expect(s.days[0].ratio.calories).toBeCloseTo(1.3)
    expect(s.days[0].ratio.fat).toBeCloseTo(1.3)
    expect(s.days[0].ratio.protein).toBe(1)
    expect(s.days[0].ratio.carbs).toBe(0)
  })

  it('missing targets: day target null, ratio 0, week target null', () => {
    const s = weekSummary(week, { '2026-11-09': { calories: 1800 } }, (d) => (d === '2026-11-12' ? null : T), '2026-11-15')
    expect(s.days[3].target).toBeNull()
    expect(s.days[3].ratio).toEqual({ calories: 0, protein: 0, fat: 0, carbs: 0 })
    expect(s.days[0].target).not.toBeNull()
    expect(s.target).toBeNull()
    const none = weekSummary(week, { '2026-11-09': { calories: 1800 } }, () => null, '2026-11-15')
    expect(none.days[0].ratio.calories).toBe(0)
  })

  it('a zero target gives ratio 0 instead of dividing by zero', () => {
    const s = weekSummary(week, { '2026-11-09': { calories: 1800, carbs: 20 } }, () => ({ ...T, carbsG: 0 }), '2026-11-15')
    expect(s.days[0].ratio.carbs).toBe(0)
  })

  it('sums different daily targets over the 7 days', () => {
    const s = weekSummary(week, {}, (d) => (d === '2026-11-14' || d === '2026-11-15' ? { ...T, kcal: 2500 } : T), '2026-11-15')
    expect(s.target?.calories).toBe(5 * 2000 + 2 * 2500)
    expect(s.target?.protein).toBe(7 * 150)
  })

  it('treats null values as 0', () => {
    const s = weekSummary(week, { '2026-11-09': { calories: 1500, protein: null, fat: null, carbs: null } }, flat, '2026-11-15')
    expect(s.days[0].eaten).toEqual({ calories: 1500, protein: 0, fat: 0, carbs: 0 })
    expect(s.days[0].hasData).toBe(true)
  })

  it('a 600 kcal day counts as logged and goes into the average', () => {
    const s = weekSummary(week, { '2026-11-09': { calories: 600 }, '2026-11-10': { calories: 2000 } }, flat, '2026-11-15')
    expect(s.loggedDays).toBe(2)
    expect(s.average?.calories).toBe(1300)
  })
})

describe('hasLoggedCalories', () => {
  it('counts every day with calories, partial or not', () => {
    expect(hasLoggedCalories({ calories: 600 })).toBe(true)
    expect(hasLoggedCalories({ calories: 1 })).toBe(true)
    expect(hasLoggedCalories({ calories: 0 })).toBe(false)
    expect(hasLoggedCalories({ calories: null })).toBe(false)
    expect(hasLoggedCalories({})).toBe(false)
  })
})

describe('isoWeekNumber', () => {
  it('follows ISO-8601', () => {
    expect(isoWeekNumber('2026-11-10')).toBe(46)
    expect(isoWeekNumber('2027-01-01')).toBe(53)
    expect(isoWeekNumber('2024-12-30')).toBe(1)
    expect(isoWeekNumber('2026-01-01')).toBe(1)
    expect(isoWeekNumber('2021-01-03')).toBe(53)
    expect(isoWeekNumber('2026-11-15')).toBe(46)
    expect(isoWeekNumber('2026-11-16')).toBe(47)
  })
})
