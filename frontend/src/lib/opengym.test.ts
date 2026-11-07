import { describe, expect, it } from 'vitest'
import { parseOpenGymExport, toDay, type OpenGymParsedData } from './opengym'

const ok = (r: ReturnType<typeof parseOpenGymExport>): OpenGymParsedData => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.value
}

const sample = {
  app: 'openGym',
  version: 2,
  exercises: [{ id: 'bench', name: 'Bench Press', muscleGroup: 'chest' }],
  weights: [
    { date: '2026-11-02', weight: 82.4 },
    { date: '2026-11-03', weight: 82.1, unit: 'kg' },
  ],
  workouts: [
    { id: 'w1', date: '2026-11-02', totalVolume: 5230.5, durationSeconds: 3600, exercisesCount: 5, muscleGroups: ['chest', 'triceps'] },
    { id: 'w2', date: '2026-11-04', totalVolume: 6100, durationSeconds: 4200, exercisesCount: 6, muscleGroups: ['back', 'biceps'] },
  ],
}

describe('parseOpenGymExport: valid exports', () => {
  it('reads weigh-ins and workouts from JSON text and from an object', () => {
    for (const input of [JSON.stringify(sample), sample]) {
      const v = ok(parseOpenGymExport(input))
      expect(v.weights).toEqual([
        { date: '2026-11-02', kg: 82.4 },
        { date: '2026-11-03', kg: 82.1 },
      ])
      expect(v.workouts).toEqual([
        { date: '2026-11-02', volumeKg: 5231, durationSeconds: 3600, exercisesCount: 5, muscleGroups: ['chest', 'triceps'] },
        { date: '2026-11-04', volumeKg: 6100, durationSeconds: 4200, exercisesCount: 6, muscleGroups: ['back', 'biceps'] },
      ])
      expect(v.skipped).toEqual({ invalidDate: 0, invalidValue: 0, unknownUnit: 0, duplicateWeights: 0, duplicateWorkouts: 0 })
    }
  })

  it('tolerates a byte-order mark, wrapped content and alternative field names', () => {
    const wrapped = { data: { weightLogs: [{ day: '2026-11-05', kg: '81,9' }], sessions: [{ startedAt: '2026-11-05T18:00:00', durationMinutes: 45 }] } }
    const v = ok(parseOpenGymExport(`﻿${JSON.stringify(wrapped)}`))
    expect(v.weights).toEqual([{ date: '2026-11-05', kg: 81.9 }])
    expect(v.workouts).toEqual([{ date: '2026-11-05', volumeKg: null, durationSeconds: 2700, exercisesCount: null, muscleGroups: [] }])
  })

  it('works out missing totals from the sets, exercises and end time', () => {
    const v = ok(
      parseOpenGymExport(
        {
          workouts: [
            {
              date: '2026-11-06T17:00:00Z',
              endedAt: '2026-11-06T18:15:00Z',
              exercises: [
                {
                  muscleGroup: 'legs',
                  sets: [
                    { weight: 100, reps: 5 },
                    { weight: 100, reps: 5 },
                  ],
                },
                { muscleGroups: ['legs', 'glutes'], sets: [{ weight: 60, reps: 10 }, { reps: 8 }] },
              ],
            },
          ],
        },
        { timeZone: 'UTC' },
      ),
    )
    expect(v.workouts[0]).toEqual({ date: '2026-11-06', volumeKg: 1600, durationSeconds: 4500, exercisesCount: 2, muscleGroups: ['legs', 'glutes'] })
  })

  it('converts pounds and skips unknown units instead of guessing', () => {
    const v = ok(
      parseOpenGymExport({
        weights: [
          { date: '2026-11-01', weight: 180, unit: 'lb' },
          { date: '2026-11-02', weight: 12, unit: 'stone' },
        ],
        workouts: [{ date: '2026-11-01', totalVolume: 1000, unit: 'lbs' }],
      }),
    )
    expect(v.weights).toEqual([{ date: '2026-11-01', kg: 81.65 }])
    expect(v.workouts[0].volumeKg).toBe(454)
    expect(v.skipped.unknownUnit).toBe(1)
  })
})

describe('parseOpenGymExport: bad input never throws', () => {
  it('rejects empty, malformed and foreign files with a reason', () => {
    expect(parseOpenGymExport('')).toEqual({ ok: false, error: 'empty' })
    expect(parseOpenGymExport('   \n')).toEqual({ ok: false, error: 'empty' })
    expect(parseOpenGymExport(null)).toEqual({ ok: false, error: 'empty' })
    expect(parseOpenGymExport('{nope')).toEqual({ ok: false, error: 'invalid-json' })
    expect(parseOpenGymExport('[1,2]')).toEqual({ ok: false, error: 'not-opengym' })
    expect(parseOpenGymExport('42')).toEqual({ ok: false, error: 'not-opengym' })
    expect(parseOpenGymExport({ schemaVersion: 3, days: {} })).toEqual({ ok: false, error: 'not-opengym' })
    expect(parseOpenGymExport({ weights: [], workouts: [] })).toEqual({ ok: false, error: 'no-data' })
  })

  it('skips entries with missing or impossible dates and values, keeping the rest', () => {
    const v = ok(
      parseOpenGymExport({
        weights: [
          { weight: 80 }, // no date
          { date: '2026-02-30', weight: 80 }, // no such day
          { date: '07.11.2026', weight: 80 }, // not ISO
          { date: '2026-11-07', weight: 'heavy' },
          { date: '2026-11-07', weight: 2 }, // implausible
          { date: '2026-11-07' },
          'garbage',
          null,
          { date: '2026-11-08', weight: 79.9 },
        ],
        workouts: [{ totalVolume: 100 }, { date: 'yesterday' }, { date: '2026-11-08', durationSeconds: -5, exercisesCount: -1, totalVolume: -10 }],
      }),
    )
    expect(v.weights).toEqual([{ date: '2026-11-08', kg: 79.9 }])
    expect(v.workouts).toEqual([{ date: '2026-11-08', volumeKg: null, durationSeconds: null, exercisesCount: null, muscleGroups: [] }])
    expect(v.skipped.invalidDate).toBe(5)
    expect(v.skipped.invalidValue).toBe(5)
  })

  it('keeps one weigh-in per day: the earliest when times are known, else the first in the file', () => {
    const v = ok(
      parseOpenGymExport(
        {
          weights: [
            { date: '2026-11-02', weight: 82.4 },
            { date: '2026-11-02', weight: 83.0 },
            { date: '2026-11-03T20:00:00Z', weight: 82.9 },
            { date: '2026-11-03T06:30:00Z', weight: 82.0 },
          ],
        },
        { timeZone: 'UTC' },
      ),
    )
    expect(v.weights).toEqual([
      { date: '2026-11-02', kg: 82.4 },
      { date: '2026-11-03', kg: 82 },
    ])
    expect(v.skipped.duplicateWeights).toBe(2)
  })

  it('drops workouts repeated with the same id', () => {
    const v = ok(parseOpenGymExport({ workouts: [{ id: 7, date: '2026-11-01' }, { id: '7', date: '2026-11-01' }, { date: '2026-11-01' }] }))
    expect(v.workouts).toHaveLength(2)
    expect(v.skipped.duplicateWorkouts).toBe(1)
  })
})

describe('dates and time zones', () => {
  it('takes a plain date as written, in every time zone', () => {
    for (const tz of ['Pacific/Kiritimati', 'UTC', 'America/Los_Angeles', 'Pacific/Pago_Pago']) {
      expect(toDay('2026-11-07', tz)?.date).toBe('2026-11-07')
    }
  })

  it('puts a late-evening timestamp on the local day, not the UTC day', () => {
    // 23:30 in Berlin on 7 Nov = 22:30 UTC; 23:30 in Los Angeles on 7 Nov = 07:30 UTC on 8 Nov.
    expect(toDay('2026-11-07T22:30:00Z', 'Europe/Berlin')?.date).toBe('2026-11-07')
    expect(toDay('2026-11-08T07:30:00Z', 'America/Los_Angeles')?.date).toBe('2026-11-07')
    expect(toDay('2026-11-08T07:30:00Z', 'Asia/Tokyo')?.date).toBe('2026-11-08')
    expect(toDay('2026-11-07T23:30:00+01:00', 'Europe/Berlin')?.date).toBe('2026-11-07')
  })

  it('keeps the written day for timestamps without a zone and handles DST and epoch values', () => {
    expect(toDay('2026-03-29T02:30:00', 'Europe/Berlin')?.date).toBe('2026-03-29') // wall-clock time in the DST gap
    expect(toDay('2026-10-25T02:30:00+01:00', 'Europe/Berlin')?.date).toBe('2026-10-25') // repeated hour after DST ends
    const ms = Date.UTC(2026, 10, 7, 23, 30)
    expect(toDay(ms, 'UTC')?.date).toBe('2026-11-07')
    expect(toDay(ms / 1000, 'UTC')?.date).toBe('2026-11-07') // seconds
    expect(toDay(ms, 'Asia/Tokyo')?.date).toBe('2026-11-08')
  })

  it('rejects broken dates and an unknown time zone', () => {
    for (const bad of ['', '2026-13-01', '2026-11-31', '2026-11-07T25:00:00Z', 'nope', -1, Number.NaN, {}, true]) {
      expect(toDay(bad, 'UTC')).toBeNull()
    }
    expect(toDay('2026-11-07T12:00:00Z', 'Mars/Olympus')).toBeNull()
  })

  it('passes the time zone through the parser', () => {
    const late = { workouts: [{ date: '2026-11-08T07:30:00Z' }] }
    expect(ok(parseOpenGymExport(late, { timeZone: 'America/Los_Angeles' })).workouts[0].date).toBe('2026-11-07')
    expect(ok(parseOpenGymExport(late, { timeZone: 'Europe/Berlin' })).workouts[0].date).toBe('2026-11-08')
  })
})
