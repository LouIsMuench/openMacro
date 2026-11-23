import { describe, expect, it } from 'vitest'
import { DEFAULT_REMINDERS, nextCheckInDate, planReminders, pluginWeekday, REMINDER_IDS } from './reminders'

describe('reminders', () => {
  it('plans nothing by default and only valid times', () => {
    expect(planReminders(DEFAULT_REMINDERS, '2026-11-06')).toEqual([])
    expect(planReminders({ weighIn: '25:00', log: 'x', checkIn: null }, '2026-11-06')).toEqual([])
  })

  it('daily weigh-in and log reminders, weekly check-in on the check-in weekday', () => {
    const r = planReminders({ weighIn: '07:30', log: '20:05', checkIn: '09:00' }, '2026-11-09') // a Monday
    expect(r.map(({ id, hour, minute, weekday }) => ({ id, hour, minute, weekday }))).toEqual([
      { id: REMINDER_IDS.weighIn, hour: 7, minute: 30, weekday: undefined },
      { id: REMINDER_IDS.log, hour: 20, minute: 5, weekday: undefined },
      { id: REMINDER_IDS.checkIn, hour: 9, minute: 0, weekday: 2 },
    ])
  })

  it('uses the plugin weekday numbering (1 = Sunday)', () => {
    expect(pluginWeekday('2026-11-08')).toBe(1)
    expect(pluginWeekday('2026-11-14')).toBe(7)
    expect(pluginWeekday('2026-11-09')).toBe(2) // Monday
  })

  it('finds the next check-in day', () => {
    expect(nextCheckInDate(null, '2026-11-06')).toBe('2026-11-06')
    expect(nextCheckInDate('2026-11-02', '2026-11-06')).toBe('2026-11-09')
    expect(nextCheckInDate('2026-10-20', '2026-11-06')).toBe('2026-11-10') // overdue: keeps the weekday rhythm
    expect(nextCheckInDate('2026-10-30', '2026-11-06')).toBe('2026-11-06') // exactly 7 days
    // With a check-in weekday (0 = Monday; 2026-11-06 is a Friday)
    expect(nextCheckInDate('2026-11-02', '2026-11-06', 0)).toBe('2026-11-09')
    expect(nextCheckInDate('2026-10-20', '2026-11-06', 0)).toBe('2026-11-09') // overdue: next Monday
    expect(nextCheckInDate(null, '2026-11-06', 0)).toBe('2026-11-06')
  })
})
