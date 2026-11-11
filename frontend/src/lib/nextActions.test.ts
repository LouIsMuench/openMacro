import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import { actionKey, dismissActions, nextActions, visibleActions, type NextAction } from './nextActions'
import type { UsualMeal } from './suggestions'

const day = (date: string, patch = {}) => ({ ...emptyDay(date), ...patch })
const meal = { hour: 18, names: ['Rice'] } as unknown as UsualMeal

describe('up next on the dashboard', () => {
  it('the usual meal, weigh-in (for people who weigh in), then the check-in', () => {
    const days = {
      '2026-11-05': day('2026-11-05', { scaleWeight: 86.5, calories: 2000 }),
      '2026-11-06': day('2026-11-06', { calories: 900 }),
    }
    const a = nextActions({ days, today: '2026-11-06', meal, checkInDaysLeft: 2 })
    expect(a).toEqual([
      { kind: 'meal', meal },
      { kind: 'weigh', last: { date: '2026-11-05', kg: 86.5 } },
      { kind: 'checkin', daysLeft: 2, logged: 2 },
    ])
  })

  it('a due backup only after a week of use, and never as a fourth line', () => {
    const days = { '2026-11-06': day('2026-11-06', { scaleWeight: 86 }) }
    const due = { due: true, daysSince: null }
    expect(nextActions({ days, today: '2026-11-06', meal: null, checkInDaysLeft: null, backup: due, startDate: '2026-11-01' })).toEqual([])
    const weighed = { '2026-11-08': day('2026-11-08', { scaleWeight: 86 }) }
    expect(nextActions({ days: weighed, today: '2026-11-08', meal: null, checkInDaysLeft: 3, backup: due, startDate: '2026-11-01' })).toEqual([
      { kind: 'checkin', daysLeft: 3, logged: 0 },
      { kind: 'backup', daysSince: null },
    ])
    expect(
      nextActions({ days: weighed, today: '2026-11-08', meal: null, checkInDaysLeft: null, backup: { due: false, daysSince: 2 }, startDate: '2026-11-01' }),
    ).toEqual([])
    const full = { '2026-11-07': day('2026-11-07', { scaleWeight: 86 }) }
    expect(nextActions({ days: full, today: '2026-11-08', meal, checkInDaysLeft: 1, backup: due, startDate: '2026-10-01' }).map((a) => a.kind)).toEqual([
      'meal',
      'weigh',
      'checkin',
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

describe('dismissing up-next lines', () => {
  const weigh: NextAction = { kind: 'weigh', last: null }
  const checkin: NextAction = { kind: 'checkin', daysLeft: 2, logged: 5 }
  it('hides single lines for today only', () => {
    const d = dismissActions(undefined, '2026-11-10', [actionKey(weigh)])
    expect(visibleActions([weigh, checkin], d, '2026-11-10')).toEqual([checkin])
    expect(visibleActions([weigh, checkin], d, '2026-11-11')).toEqual([weigh, checkin])
  })
  it('"all done" hides everything; a new day starts empty', () => {
    let d = dismissActions(undefined, '2026-11-10', ['weigh'])
    d = dismissActions(d, '2026-11-10', [actionKey(weigh), actionKey(checkin)])
    expect(d.keys).toEqual(['weigh', 'checkin'])
    expect(visibleActions([weigh, checkin], d, '2026-11-10')).toEqual([])
    expect(dismissActions(d, '2026-11-11', ['checkin']).keys).toEqual(['checkin'])
  })
})
