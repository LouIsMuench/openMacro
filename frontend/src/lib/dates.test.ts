import { describe, expect, it } from 'vitest'
import { addDays, dateRange, daysBetween, isPlausibleDate, todayISO, weekdayIndex } from './dates'

describe('date helpers (UTC-based, DST-safe)', () => {
  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30') // EU DST start
    expect(addDays('2026-10-25', -1)).toBe('2026-10-24') // EU DST end
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29') // leap year
  })

  it('counts days between dates', () => {
    expect(daysBetween('2026-11-01', '2026-11-05')).toBe(4)
    expect(daysBetween('2026-11-05', '2026-11-01')).toBe(-4)
    expect(daysBetween('2024-04-10', '2026-10-20')).toBe(923)
  })

  it('builds inclusive ranges', () => {
    expect(dateRange('2026-02-27', '2026-03-02')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02'])
    expect(dateRange('2026-03-02', '2026-03-01')).toEqual([])
  })

  it('uses the local calendar day for "today"', () => {
    expect(todayISO(new Date(2026, 10, 5, 23, 59))).toBe('2026-11-05')
    expect(todayISO(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01')
    const y100 = new Date(2026, 0, 1)
    y100.setFullYear(100)
    expect(todayISO(y100)).toBe('0100-01-01') // four-digit year
  })

  it('plausible import dates: real calendar days from 2000-01-01 to tomorrow', () => {
    const today = '2026-11-15'
    expect(isPlausibleDate('2024-04-10', today)).toBe(true)
    expect(isPlausibleDate('2000-01-01', today)).toBe(true)
    expect(isPlausibleDate('2026-11-16', today)).toBe(true) // tomorrow (time zones)
    expect(isPlausibleDate('2024-02-29', today)).toBe(true)
    expect(isPlausibleDate('2026-11-17', today)).toBe(false)
    expect(isPlausibleDate('9999-12-31', today)).toBe(false)
    expect(isPlausibleDate('1999-12-31', today)).toBe(false)
    expect(isPlausibleDate('0100-01-01', today)).toBe(false)
    expect(isPlausibleDate('100-01-01', today)).toBe(false)
    expect(isPlausibleDate('2024-13-45', today)).toBe(false)
    expect(isPlausibleDate('2023-02-29', today)).toBe(false)
    expect(isPlausibleDate('2024-04-10T00:00', today)).toBe(false)
  })

  it('weekdayIndex is Monday-first', () => {
    expect(weekdayIndex('2026-11-09')).toBe(0) // Monday
    expect(weekdayIndex('2026-11-12')).toBe(3) // Thursday
    expect(weekdayIndex('2026-11-15')).toBe(6) // Sunday
    expect(weekdayIndex('2028-02-29')).toBe(1) // leap day, Tuesday
    expect(weekdayIndex('2026-03-29')).toBe(6) // EU DST start, Sunday
  })
})
