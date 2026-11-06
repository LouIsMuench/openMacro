import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import { nextActions } from './nextActions'
import type { UsualMeal } from './suggestions'

const day = (date: string, patch = {}) => ({ ...emptyDay(date), ...patch })
const meal = { hour: 18, names: ['Rice'] } as unknown as UsualMeal

describe('up next on the dashboard', () => {
  it('weigh-in (for people who weigh in), the usual meal, then the check-in', () => {
    const days = {
      '2026-11-05': day('2026-11-05', { scaleWeight: 86.5, calories: 2000 }),
      '2026-11-06': day('2026-11-06', { calories: 900 }),
    }
    const a = nextActions({ days, today: '2026-11-06', meal, checkInDaysLeft: 2 })
    expect(a).toEqual([
      { kind: 'weigh', last: { date: '2026-11-05', kg: 86.5 } },
      { kind: 'meal', meal },
      { kind: 'checkin', daysLeft: 2, logged: 2 },
    ])
  })

  it('nothing to weigh when already weighed or never weighing; no check-in without targets', () => {
    const weighed = { '2026-11-06': day('2026-11-06', { scaleWeight: 86 }) }
    expect(nextActions({ days: weighed, today: '2026-11-06', meal: null, checkInDaysLeft: null })).toEqual([])
    const old = { '2026-10-01': day('2026-10-01', { scaleWeight: 90 }) }
    expect(nextActions({ days: old, today: '2026-11-06', meal: null, checkInDaysLeft: 0 })).toEqual([{ kind: 'checkin', daysLeft: 0, logged: 0 }])
  })
})

describe('last weigh-in', () => {
  it('finds the latest weigh-in before the date within the window', async () => {
    const { lastWeighIn } = await import('./nextActions')
    const days = {
      '2026-11-01': day('2026-11-01', { scaleWeight: 87 }),
      '2026-11-04': day('2026-11-04', { scaleWeight: 86 }),
      '2026-11-06': day('2026-11-06', { scaleWeight: 85 }),
    }
    expect(lastWeighIn(days, '2026-11-06', 14)).toEqual({ date: '2026-11-04', kg: 86 }) // the day itself does not count
    expect(lastWeighIn(days, '2026-11-06', 1)).toBeNull()
  })
})
