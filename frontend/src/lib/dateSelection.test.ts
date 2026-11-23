import { describe, expect, it } from 'vitest'
import { addMonths, monthGrid, monthStart, tapRange, toggleDate } from './dateSelection'

describe('calendar month', () => {
  it('month start and month steps across years', () => {
    expect(monthStart('2026-11-23')).toBe('2026-11-01')
    expect(addMonths('2026-11-23', 1)).toBe('2026-12-01')
    expect(addMonths('2026-11-01', 2)).toBe('2027-01-01')
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-01')
    expect(addMonths('2026-01-15', -13)).toBe('2024-12-01')
  })

  it('full Monday-first weeks, neighbouring days marked', () => {
    // November 2026: the 1st is a Sunday, the 30th a Monday.
    const weeks = monthGrid('2026-11-08')
    expect(weeks).toHaveLength(6)
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    expect(weeks[0][0]).toEqual({ date: '2026-10-26', inMonth: false })
    expect(weeks[0][6]).toEqual({ date: '2026-11-01', inMonth: true })
    expect(weeks[5][0]).toEqual({ date: '2026-11-30', inMonth: true })
    expect(weeks[5][6]).toEqual({ date: '2026-12-06', inMonth: false })
  })

  it('a month starting on Monday has no leading days', () => {
    // June 2026 starts on a Monday and ends on a Tuesday.
    const weeks = monthGrid('2026-06-10')
    expect(weeks[0][0]).toEqual({ date: '2026-06-01', inMonth: true })
    expect(weeks.at(-1)?.at(-1)?.date).toBe('2026-07-05')
  })
})

describe('date selection', () => {
  it('dates mode toggles single days, sorted', () => {
    let s = toggleDate([], '2026-11-12')
    s = toggleDate(s, '2026-11-09')
    expect(s).toEqual(['2026-11-09', '2026-11-12'])
    expect(toggleDate(s, '2026-11-12')).toEqual(['2026-11-09'])
  })

  it('ranges mode: anchor, then the span in either order, merged with earlier days', () => {
    let s = tapRange({ selected: ['2026-11-04'], anchor: null }, '2026-11-14')
    expect(s).toEqual({ selected: ['2026-11-04'], anchor: '2026-11-14' })
    s = tapRange(s, '2026-11-12')
    expect(s).toEqual({ selected: ['2026-11-04', '2026-11-12', '2026-11-13', '2026-11-14'], anchor: null })
  })

  it('ranges mode: a tap on a selected day without an anchor removes it; blocked days are skipped', () => {
    expect(tapRange({ selected: ['2026-11-04', '2026-11-05'], anchor: null }, '2026-11-05')).toEqual({ selected: ['2026-11-04'], anchor: null })
    const s = tapRange({ selected: [], anchor: '2026-11-07' }, '2026-11-09', ['2026-11-08'])
    expect(s.selected).toEqual(['2026-11-07', '2026-11-09'])
  })
})
