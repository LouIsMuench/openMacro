import { describe, expect, it } from 'vitest'
import { collapseEmptyHours } from './timeline'

const H = Array.from({ length: 18 }, (_, i) => i + 6) // 06–23

describe('collapsing empty hours', () => {
  it('folds runs of 3+ empty hours before now; later hours stay open', () => {
    const rows = collapseEmptyHours(H, new Set([8, 12]), { before: 18 })
    expect(rows.slice(0, 5)).toEqual([
      { kind: 'hour', hour: 6 },
      { kind: 'hour', hour: 7 },
      { kind: 'hour', hour: 8 },
      { kind: 'gap', from: 9, to: 11, hours: [9, 10, 11] },
      { kind: 'hour', hour: 12 },
    ])
    expect(rows).toContainEqual({ kind: 'gap', from: 13, to: 17, hours: [13, 14, 15, 16, 17] })
    expect(rows.filter((r) => r.kind === 'hour' && r.hour >= 18)).toHaveLength(6)
  })

  it('keeps short runs and explicitly opened hours', () => {
    expect(collapseEmptyHours([6, 7, 8], new Set([8]))).toEqual([
      { kind: 'hour', hour: 6 },
      { kind: 'hour', hour: 7 },
      { kind: 'hour', hour: 8 },
    ])
    const rows = collapseEmptyHours(H, new Set(), { open: new Set([10]) })
    expect(rows[0]).toEqual({ kind: 'gap', from: 6, to: 9, hours: [6, 7, 8, 9] })
    expect(rows[1]).toEqual({ kind: 'hour', hour: 10 })
  })

  it('only joins consecutive hours (early-morning entries before 06:00)', () => {
    const rows = collapseEmptyHours([2, 6, 7, 8, 9], new Set([2]))
    expect(rows).toEqual([
      { kind: 'hour', hour: 2 },
      { kind: 'gap', from: 6, to: 9, hours: [6, 7, 8, 9] },
    ])
  })
})
