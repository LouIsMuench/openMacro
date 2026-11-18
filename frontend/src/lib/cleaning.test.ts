import { describe, expect, it } from 'vitest'
import { detectTrackingStart, hasLoggedCalories, hasValidCalories, isPartialDay, sanitizeSteps } from './cleaning'

describe('cleaning', () => {
  it('detects the start of continuous tracking after a >180-day gap', () => {
    expect(detectTrackingStart(['2023-03-14', '2023-03-15', '2024-04-10', '2024-04-11'])).toBe('2024-04-10')
    expect(detectTrackingStart(['2024-01-01', '2024-06-01'])).toBeNull() // 152 days
  })

  it('treats steps < 1000 as sensor dropouts', () => {
    expect(sanitizeSteps(0)).toBeNull()
    expect(sanitizeSteps(999)).toBeNull()
    expect(sanitizeSteps(1000)).toBe(1000)
    expect(sanitizeSteps(null)).toBeNull()
    expect(sanitizeSteps(Number.NaN)).toBeNull()
    expect(sanitizeSteps(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('flags 0 < kcal < 800 as partial unless marked complete', () => {
    expect(isPartialDay(799)).toBe(true)
    expect(isPartialDay(800)).toBe(false)
    expect(isPartialDay(0)).toBe(false)
    expect(hasValidCalories({ calories: 500, isPartial: true })).toBe(false)
    expect(hasValidCalories({ calories: 500, isPartial: true, markedComplete: true })).toBe(true)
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
