import { describe, expect, it } from 'vitest'
import { extent, interpolateGaps, linePath, niceTicks, rangeStart } from './analytics'

describe('chart helpers', () => {
  it('range start index', () => {
    expect(rangeStart(100, '1W')).toBe(93)
    expect(rangeStart(10, '1M')).toBe(0)
    expect(rangeStart(400, '1Y')).toBe(35)
    expect(rangeStart(100, 'All')).toBe(0)
  })

  it('interpolates inner gaps only', () => {
    expect(interpolateGaps([null, 80, null, null, 83, null])).toEqual([null, 80, 81, 82, 83, null])
    expect(interpolateGaps([null, null])).toEqual([null, null])
  })

  it('extent pads and enforces a minimum span', () => {
    expect(
      extent(
        [
          [80, 82],
          [null, 81],
        ],
        0,
      ),
    ).toEqual([80, 82])
    expect(extent([[80, 80]], 0, 2)).toEqual([79, 81])
    expect(extent([[null]])).toBeNull()
  })

  it('nice ticks', () => {
    expect(niceTicks(78.3, 82.9)).toEqual([79, 80, 81, 82])
    expect(niceTicks(2400, 2900)).toEqual([2400, 2500, 2600, 2700, 2800, 2900])
  })

  it('line path breaks at gaps', () => {
    expect(
      linePath(
        [1, 2, null, 4],
        (i) => i * 10,
        (v) => v,
      ),
    ).toBe('M0.0,1.0L10.0,2.0M30.0,4.0')
  })
})

describe('day / week / month aggregation', () => {
  it('buckets by ISO week and calendar month', async () => {
    const { bucketDates, aggregateMean, aggregateAny } = await import('./analytics')
    const dates = ['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03'] // Thu..Tue
    const w = bucketDates(dates, 'W')
    expect(w.dates).toEqual(['2026-10-26', '2026-11-02'])
    expect(w.members).toEqual([
      [0, 1, 2, 3],
      [4, 5],
    ])
    const m = bucketDates(dates, 'M')
    expect(m.dates).toEqual(['2026-10-01', '2026-11-01'])
    expect(aggregateMean([80, null, 82, 84, null, null], w)).toEqual([82, null])
    expect(aggregateAny([false, false, true, false, false, false], m)).toEqual([true, false])
    expect(bucketDates(dates, 'D').members).toHaveLength(6)
  })

  it('expanded axis adds context around the data', async () => {
    const { axisDomain } = await import('./analytics')
    expect(axisDomain([[2600, 2620]], 'fit', 100)).toEqual([2554, 2666]) // span widened to 100, padded 6 %
    expect(axisDomain([[2600, 2620]], 'expanded', 100)).toEqual([2354, 2866]) // + max(0.75 · 112, 200) on each side
    const fit = axisDomain([[2600, 2620]], 'fit', 100)!
    const wide = axisDomain([[2600, 2620]], 'expanded', 100)!
    expect(wide[0]).toBeLessThan(fit[0])
    expect(wide[1] - wide[0]).toBeGreaterThan((fit[1] - fit[0]) * 2)
  })
})
