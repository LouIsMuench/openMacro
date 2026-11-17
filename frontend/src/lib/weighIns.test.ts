import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import type { DayLog } from './types'
import { applyDailyWeight, byTime, dailyWeight, readingsOf, replaceSourceReadings, setOwnWeight, timeOf, withReadings, type WeighIn } from './weighIns'

const day = (patch: Partial<DayLog> = {}): DayLog => ({ ...emptyDay('2026-11-05'), ...patch })
const hc = (at: string, kg: number): WeighIn => ({ at, kg, src: 'health' })

describe('day value', () => {
  const readings = [hc('21:40', 83.0), hc('07:12', 82.1), hc('12:30', 82.6)]

  it('first (default), average or last of the day, by time', () => {
    expect(dailyWeight(readings).kg).toBe(82.1)
    expect(dailyWeight(readings, 'last').kg).toBe(83.0)
    expect(dailyWeight(readings, 'avg').kg).toBe(82.57)
    expect(dailyWeight([]).kg).toBeNull()
  })

  it('your own reading decides as soon as there is one', () => {
    const mine: WeighIn = { at: '22:00', kg: 81.5 }
    expect(dailyWeight([...readings, mine]).kg).toBe(81.5)
    expect(dailyWeight([...readings, mine], 'avg').kg).toBe(81.5)
  })

  it('a reading without a time sorts as noon', () => {
    expect(dailyWeight([{ at: null, kg: 80, src: 'opengym' }, hc('07:00', 81)]).kg).toBe(81)
    expect(dailyWeight([{ at: null, kg: 80, src: 'opengym' }, hc('13:00', 81)]).kg).toBe(80)
  })
})

describe('withReadings / readingsOf', () => {
  it('keeps a single untimed weigh-in in the old shape', () => {
    const d = withReadings(day(), [{ at: null, kg: 80 }])
    expect(d).toMatchObject({ scaleWeight: 80 })
    expect(d.weighIns).toBeUndefined()
    expect(d.sources).toBeUndefined()
    expect(readingsOf(d)).toEqual([{ at: null, kg: 80 }])
  })

  it('reads an old imported day as one reading with its source', () => {
    expect(readingsOf(day({ scaleWeight: 80, sources: { scaleWeight: 'health' } }))).toEqual([{ at: null, kg: 80, src: 'health' }])
  })

  it('stores several readings sorted, the day value and its import marker', () => {
    const d = withReadings(day({ sources: { steps: 'health' } }), [hc('21:40', 83), hc('07:12', 82.1)])
    expect(d.weighIns?.map((r) => r.at)).toEqual(['07:12', '21:40'])
    expect(d.scaleWeight).toBe(82.1)
    expect(d.sources).toEqual({ steps: 'health', scaleWeight: 'health' })
  })

  it('no readings: no weight, no body fat, no marker', () => {
    const d = withReadings(day({ scaleWeight: 80, fatPercent: 20, sources: { scaleWeight: 'health' }, weighIns: [hc('07:00', 80)] }), [])
    expect(d).toMatchObject({ scaleWeight: null, fatPercent: null })
    expect(d.weighIns).toBeUndefined()
    expect(d.sources).toBeUndefined()
  })
})

describe('imports and own values', () => {
  it('an import replaces only its own readings', () => {
    let d = replaceSourceReadings(day(), 'health', [{ at: '07:12', kg: 82.1 }])
    d = replaceSourceReadings(d, 'opengym', [{ at: null, kg: 82.4 }])
    d = replaceSourceReadings(d, 'health', [
      { at: '07:10', kg: 82.0 },
      { at: '21:00', kg: 83.1 },
    ])
    expect(d.weighIns).toEqual([hc('07:10', 82.0), { at: null, kg: 82.4, src: 'opengym' }, hc('21:00', 83.1)])
    expect(d.scaleWeight).toBe(82.0)
    expect(d.sources?.scaleWeight).toBe('health')
  })

  it('a typed weight becomes your reading and wins; imports stay for reference', () => {
    const imported = replaceSourceReadings(day(), 'health', [
      { at: '07:12', kg: 82.1 },
      { at: '21:40', kg: 83.0 },
    ])
    const mine = setOwnWeight(imported, 81.9)
    expect(mine.scaleWeight).toBe(81.9)
    expect(mine.sources?.scaleWeight).toBeUndefined()
    expect(mine.weighIns).toHaveLength(3)
    // A later import does not change your value.
    const again = replaceSourceReadings(mine, 'health', [{ at: '07:12', kg: 82.3 }])
    expect(again.scaleWeight).toBe(81.9)
    // Correcting it again changes your reading, not a new one.
    expect(setOwnWeight(again, 81.7).weighIns?.filter((r) => !r.src)).toEqual([{ at: null, kg: 81.7 }])
  })

  it('saving the shown value unchanged keeps the readings; null removes them all', () => {
    const imported = replaceSourceReadings(day(), 'health', [
      { at: '07:12', kg: 82.1 },
      { at: '21:40', kg: 83.0 },
    ])
    expect(setOwnWeight(imported, 82.1)).toBe(imported)
    const gone = setOwnWeight(imported, null)
    expect(gone.scaleWeight).toBeNull()
    expect(gone.weighIns).toBeUndefined()
  })

  it('a day with one plain weigh-in behaves as before', () => {
    expect(setOwnWeight(day({ scaleWeight: 80 }), 79.5)).toMatchObject({ scaleWeight: 79.5 })
    expect(setOwnWeight(day({ scaleWeight: 80 }), 79.5).weighIns).toBeUndefined()
  })
})

describe('changing the daily-value choice', () => {
  it('recomputes days with several readings and returns the same object when nothing changes', () => {
    const d = replaceSourceReadings(day(), 'health', [
      { at: '07:00', kg: 82 },
      { at: '21:00', kg: 83 },
    ])
    const days = { '2026-11-05': d, '2026-11-04': day({ date: '2026-11-04', scaleWeight: 80 }) }
    const last = applyDailyWeight(days, 'last')
    expect(last['2026-11-05'].scaleWeight).toBe(83)
    expect(last['2026-11-04']).toBe(days['2026-11-04'])
    expect(applyDailyWeight(days, 'first')).toBe(days)
  })
})

it('timeOf gives the local time of an instant', () => {
  expect(timeOf(new Date(2026, 10, 5, 7, 9).toISOString())).toBe('07:09')
  expect(timeOf('nope')).toBeNull()
})

it('byTime orders by minute of the day; no time or a malformed one counts as noon', () => {
  expect(byTime(hc('07:12', 1), hc('21:40', 1))).toBe(-868)
  expect(byTime({ at: null, kg: 1 }, hc('12:00', 1))).toBe(0)
  expect(byTime({ at: '7:05', kg: 1 }, hc('12:01', 1))).toBe(-1)
  const sorted = [hc('21:40', 4), { at: null, kg: 2 }, hc('07:12', 1), { at: '7:05', kg: 3 }].sort(byTime)
  expect(sorted.map((r) => r.kg)).toEqual([1, 2, 3, 4])
})
