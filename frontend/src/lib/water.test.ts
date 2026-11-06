import { describe, expect, it } from 'vitest'
import { addWater, waterFraction } from './water'

describe('water', () => {
  it('adds and removes, never below 0', () => {
    expect(addWater(null, 250)).toBe(250)
    expect(addWater(250, 250)).toBe(500)
    expect(addWater(250, -250)).toBeNull()
    expect(addWater(100, -250)).toBeNull()
  })
  it('fraction of the goal, capped for the bar', () => {
    expect(waterFraction(1250, 2500)).toBe(0.5)
    expect(waterFraction(3000, 2500)).toBe(1)
    expect(waterFraction(null, 2500)).toBe(0)
  })
})
