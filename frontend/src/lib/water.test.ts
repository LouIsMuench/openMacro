import { describe, expect, it } from 'vitest'
import { addWater } from './water'

describe('water', () => {
  it('adds and removes, never below 0', () => {
    expect(addWater(null, 250)).toBe(250)
    expect(addWater(250, 250)).toBe(500)
    expect(addWater(250, -250)).toBeNull()
    expect(addWater(100, -250)).toBeNull()
  })
})
