import { describe, expect, it } from 'vitest'
import { collapseEmptyHours, foldBefore } from './timeline'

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

  it('with minRun 1 folds every empty past hour, also single ones between meals', () => {
    const rows = collapseEmptyHours(H.slice(0, 6), new Set([7]), { before: foldBefore('2026-11-11', '2026-11-11', 13), minRun: 1 })
    expect(rows).toEqual([
      { kind: 'gap', from: 6, to: 6, hours: [6] },
      { kind: 'hour', hour: 7 },
      { kind: 'gap', from: 8, to: 10, hours: [8, 9, 10] },
      { kind: 'hour', hour: 11 },
    ])
  })
})

describe('fold limit', () => {
  it('today: everything ending more than 2 hours before now (13:46 → before 11:00)', () => {
    expect(foldBefore('2026-11-11', '2026-11-11', 13)).toBe(11)
    expect(foldBefore('2026-11-11', '2026-11-11', 1)).toBe(0)
  })
  it('past days fold all empty hours, future days none', () => {
    expect(foldBefore('2026-11-07', '2026-11-11', 10)).toBe(24)
    expect(foldBefore('2026-11-12', '2026-11-11', 10)).toBe(0)
  })
})
