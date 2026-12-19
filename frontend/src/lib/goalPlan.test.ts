import { describe, expect, it } from 'vitest'
import { kgPerWeek, paceOf, projectedEndDate, rateFromKgPerWeek, WEEKS_PER_MONTH, weightForBodyFat } from './goalPlan'

describe('goal plan', () => {
  it('converts between % body weight and kg', () => {
    expect(kgPerWeek(-1.29, 85.3)).toBeCloseTo(-1.1, 2)
    expect(kgPerWeek(-1.29, 85.3) * WEEKS_PER_MONTH).toBeCloseTo(-4.4, 1)
    expect(rateFromKgPerWeek(-1.1, 85.3)).toBeCloseTo(-1.29, 2)
    expect(rateFromKgPerWeek(1, 0)).toBe(0)
  })

  it('labels the pace, stricter for gaining', () => {
    expect(paceOf(-0.25)).toBe('slower')
    expect(paceOf(-0.5)).toBe('moderate')
    expect(paceOf(-1)).toBe('fast')
    expect(paceOf(-1.29)).toBe('caution')
    expect(paceOf(0.25)).toBe('moderate')
    expect(paceOf(0.8)).toBe('caution')
  })

  it('projects the end date, or none when the goal is in the other direction', () => {
    expect(projectedEndDate(80, 76, -0.5, '2026-11-06')).toBe('2027-01-15') // 4 kg at 0.4 kg/week = 10 weeks
    expect(projectedEndDate(80, 84, -0.5, '2026-11-06')).toBeNull()
    expect(projectedEndDate(80, null, -0.5, '2026-11-06')).toBeNull()
    expect(projectedEndDate(80, 76, 0, '2026-11-06')).toBeNull()
  })

  it('uses the overview rule: none when the goal is reached (within 0.05 kg) or more than 260 weeks away', () => {
    expect(projectedEndDate(76.02, 76, -0.5, '2026-11-06')).toBeNull()
    expect(projectedEndDate(80, 40, -0.1, '2026-11-06')).toBeNull() // 40 kg at 0.08 kg/week = 500 weeks
  })

  it('turns a target body fat into a weight, with the lean mass unchanged', () => {
    // 80 kg at 25 % is 60 kg lean mass; at 15 % body fat that same lean mass weighs 60 / 0.85 kg.
    expect(weightForBodyFat(80, 25, 15)).toBeCloseTo(70.59, 2)
    expect(weightForBodyFat(80, 20, 20)).toBe(80)
    expect(weightForBodyFat(80, 15, 25)).toBeCloseTo(90.67, 2) // gaining works the same way
    expect(weightForBodyFat(80, 0, 15)).toBeNull()
    expect(weightForBodyFat(80, 25, 70)).toBeNull()
    expect(weightForBodyFat(80, 25, Number.NaN)).toBeNull()
    expect(weightForBodyFat(0, 25, 15)).toBeNull()
  })
})
