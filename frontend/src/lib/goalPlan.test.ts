import { describe, expect, it } from 'vitest'
import { change, kgPerWeek, paceOf, projectedEndDate, rateFromKgPerWeek, WEEKS_PER_MONTH } from './goalPlan'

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

  it('describes changes of the weekly averages', () => {
    expect(change(1514, 1508)).toEqual({ dir: 'down', by: 6 })
    expect(change(55, 56)).toEqual({ dir: 'up', by: 1 })
    expect(change(45, 45)).toEqual({ dir: 'same', by: 0 })
    expect(change(null, 45)).toEqual({ dir: 'same', by: 0 })
  })
})
