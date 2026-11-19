import { describe, expect, it } from 'vitest'
import { normName } from './text'

describe('normName', () => {
  it('normalises case, accents and spaces', () => {
    expect(normName('  Hâfer \t FLÖCKEN ')).toBe('hafer flocken')
    expect(normName('Crème  brûlée')).toBe('creme brulee')
    expect(normName(undefined)).toBe('')
    expect(normName(null)).toBe('')
  })
})
