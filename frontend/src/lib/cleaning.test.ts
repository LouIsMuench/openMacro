import { describe, expect, it } from 'vitest'
import { baselineSteps, cleanDays, detectTrackingStart, hasValidCalories, isPartialDay, sanitizeSteps } from './cleaning'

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
  })

  it('flags 0 < kcal < 800 as partial unless marked complete', () => {
    expect(isPartialDay(799)).toBe(true)
    expect(isPartialDay(800)).toBe(false)
    expect(isPartialDay(0)).toBe(false)
    expect(hasValidCalories({ calories: 500, isPartial: true })).toBe(false)
    expect(hasValidCalories({ calories: 500, isPartial: true, markedComplete: true })).toBe(true)
  })

  it('averages valid steps with a 7815 fallback', () => {
    expect(baselineSteps([500, null, 8000, 10000])).toBe(9000)
    expect(baselineSteps([0, null])).toBe(7815)
  })

  it('cleanDays applies all rules', () => {
    const [d] = cleanDays([{ date: '2024-05-01', scaleWeight: 80, steps: 300, calories: 600, protein: null, carbs: null, fat: null, isPartial: false }])
    expect(d.steps).toBeNull()
    expect(d.isPartial).toBe(true)
  })
})
