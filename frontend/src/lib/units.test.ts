import { describe, expect, it } from 'vitest'
import { cmToFtIn, ftInToCm, isPlausibleKg, kgToLb, lbToKg, perKgToPerLb } from './units'

describe('weight', () => {
  it('converts kg and lb exactly both ways', () => {
    expect(kgToLb(1)).toBeCloseTo(2.20462262, 8)
    expect(lbToKg(1)).toBe(0.45359237)
    expect(lbToKg(kgToLb(82.37))).toBeCloseTo(82.37, 10)
    expect(Math.round(kgToLb(80) * 10) / 10).toBe(176.4)
  })

  it('a weight typed in lb survives storage in kg (2 decimals) and shows the same again', () => {
    for (const lb of [100.0, 150.3, 176.4, 180.4, 199.9, 250.7, 400.1]) {
      const stored = Math.round(lbToKg(lb) * 100) / 100
      expect(Math.round(kgToLb(stored) * 10) / 10).toBe(lb)
    }
  })

  it('a plausible imported body weight is 20 to 400 kg, both bounds included', () => {
    expect([19.9, 20, 400, 400.1, Number.NaN].map(isPlausibleKg)).toEqual([false, true, true, false, false])
  })

  it('shows protein per lb', () => {
    expect(Math.round(perKgToPerLb(2.2) * 100) / 100).toBe(1)
    expect(Math.round(perKgToPerLb(0.7) * 100) / 100).toBe(0.32)
  })
})

describe('height', () => {
  it('converts cm to feet and inches with carry', () => {
    expect(cmToFtIn(180)).toEqual({ ft: 5, inch: 11 })
    expect(cmToFtIn(182.88)).toEqual({ ft: 6, inch: 0 })
    expect(cmToFtIn(182.5)).toEqual({ ft: 6, inch: 0 }) // 71.85 in rounds to 72 → 6 ft 0 in, not 5 ft 12 in
    expect(cmToFtIn(165, 0.5)).toEqual({ ft: 5, inch: 5 })
  })

  it('converts feet and inches back to cm', () => {
    expect(ftInToCm(5, 11)).toBe(180.3)
    expect(ftInToCm(6, 0)).toBe(182.9)
    expect(ftInToCm(6, null)).toBe(182.9)
    expect(ftInToCm(null, 70)).toBeNull() // inches must be below 12
    expect(ftInToCm(5, 7.5)).toBe(171.5)
  })

  it('rejects missing and impossible input', () => {
    expect(ftInToCm(null, null)).toBeNull()
    expect(ftInToCm(-1, 0)).toBeNull()
    expect(ftInToCm(5, 12)).toBeNull()
    expect(ftInToCm(0, 0)).toBeNull()
    expect(ftInToCm(Number.NaN, 1)).toBeNull()
  })

  it('round trip cm → ft/in → cm stays within half an inch', () => {
    for (let cm = 120; cm <= 230; cm += 0.5) {
      const { ft, inch } = cmToFtIn(cm)
      expect(Math.abs(ftInToCm(ft, inch)! - cm)).toBeLessThanOrEqual(1.27 + 0.05)
    }
  })
})
