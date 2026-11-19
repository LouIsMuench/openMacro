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

  it('accepts weights from 20 to 400 kg including both bounds (like every other import)', () => {
    const v = ok(
      parseOpenGymExport({
        weights: [
          { date: '2026-11-01', weight: 19.9 },
          { date: '2026-11-02', weight: 20 },
          { date: '2026-11-03', weight: 400 },
          { date: '2026-11-04', weight: 400.1 },
        ],
      }),
    )
    expect(v.weights).toEqual([
      { date: '2026-11-02', kg: 20 },
      { date: '2026-11-03', kg: 400 },
    ])
    expect(v.skipped.invalidValue).toBe(2)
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

  it('drops dates before 2000 or after tomorrow, so one stray weigh-in cannot stretch the grid', () => {
    const v = ok(
      parseOpenGymExport({
        weights: [
          { date: '1900-01-02', weight: 80 },
          { date: '2200-01-01', weight: 80 },
          { date: '1900-01-02T07:00:00Z', weight: 80 },
          { date: '2026-11-05', weight: 80 },
        ],
      }),
    )
    expect(v.weights).toEqual([{ date: '2026-11-05', kg: 80 }])
    expect(v.skipped.invalidDate).toBe(3)
    expect(toDay('1999-12-31', 'UTC')).toBeNull()
    expect(toDay(1, 'UTC')).toBeNull() // 1970 as epoch seconds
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

/** The shape openGym writes ("Export backup (JSON)": its whole app state), with made-up values. */
const openGymBackup = (unit: 'kg' | 'lb' = 'kg') => ({
  _ts: 1762500000000,
  unit,
  bwDaily: 'first',
  bodyweight: [
    { d: '2026-11-02', w: 82.4, t: 1762065000000 },
    {
      d: '2026-11-03',
      w: 82.1,
      t: 1762200000000,
      ins: [
        { id: 'a1', at: '07:12', w: 82.1, t: 1762150000000 },
        { id: 'b2', at: '21:40', w: 83.0, t: 1762200000000, src: 'health', sid: 'x' },
      ],
    },
  ],
  workouts: [
    {
      id: 'w1',
      d: '2026-11-02',
      start: Date.UTC(2026, 10, 2, 17, 5),
      end: Date.UTC(2026, 10, 2, 18, 10),
      routineId: 'r-push',
      name: 'Push',
      bw: 82.4,
      vol: 4210,
      prs: ['bench'],
      entries: [
        {
          id: 'bench',
          sets: [
            { w: 40, r: 10, done: true, phase: 'warmup' },
            { w: 80, r: 8, done: true },
            { w: 80, r: 7, done: true },
          ],
          topW: 80,
        },
        { id: 'ohp', sets: [{ w: 45, r: 8, done: true }] },
      ],
    },
    {
      id: 'w2',
      d: '2026-11-04',
      start: Date.UTC(2026, 10, 4, 17, 0),
      end: Date.UTC(2026, 10, 4, 17, 50),
      name: 'Pull',
      entries: [
        {
          id: 'row',
          sets: [
            { w: 60, r: 10, done: true },
            { w: 60, r: 10, done: false },
            { w: 30, r: 12, warmup: true },
          ],
        },
        { id: 'curl', sets: [{ w: 12, r: 12, done: false }] },
        { id: 'plank', sets: [{ s: 60, done: true }] },
      ],
    },
  ],
  routines: [],
  customEx: [],
  deleted: { workouts: { old: 1761000000000 } },
})

describe('parseOpenGymExport: real openGym backups', () => {
  it('reads bodyweight (the day value) and workouts with volume, duration and exercises', () => {
    const v = ok(parseOpenGymExport(JSON.stringify(openGymBackup())))
    expect(v.weights).toEqual([
      { date: '2026-11-02', kg: 82.4 },
      { date: '2026-11-03', kg: 82.1 },
    ])
    expect(v.workouts).toEqual([
      // vol from the file (openGym leaves warm-ups out), 65 min, two exercises
      { date: '2026-11-02', volumeKg: 4210, durationSeconds: 3900, exercisesCount: 2, muscleGroups: [] },
      // no vol: only the done work set counts (60 × 10); curl was not done, plank has no load
      { date: '2026-11-04', volumeKg: 600, durationSeconds: 3000, exercisesCount: 2, muscleGroups: [] },
    ])
    expect(v.skipped).toEqual({ invalidDate: 0, invalidValue: 0, unknownUnit: 0, duplicateWeights: 0, duplicateWorkouts: 0 })
  })

  it('converts a pound profile to kg', () => {
    const v = ok(parseOpenGymExport(openGymBackup('lb')))
    expect(v.weights[0]).toEqual({ date: '2026-11-02', kg: 37.38 }) // 82.4 lb
    expect(v.workouts[0].volumeKg).toBe(1910) // 4210 lb
  })

  it('takes the first reading when a day has no day value', () => {
    const v = ok(parseOpenGymExport({ unit: 'kg', bodyweight: [{ d: '2026-11-05', ins: [{ id: 'a', at: '07:00', w: 81.7, t: 1 }] }] }))
    expect(v.weights).toEqual([{ date: '2026-11-05', kg: 81.7 }])
  })

  it('keeps openGym’s day even for a workout that ran past midnight UTC', () => {
    const late = { unit: 'kg', workouts: [{ id: 'n', d: '2026-11-07', start: Date.UTC(2026, 10, 7, 22, 30), end: Date.UTC(2026, 10, 7, 23, 45), entries: [] }] }
    for (const tz of ['Asia/Tokyo', 'America/Los_Angeles']) expect(ok(parseOpenGymExport(late, { timeZone: tz })).workouts[0].date).toBe('2026-11-07')
  })

  it('recognizes the zip backup and says so', () => {
    expect(parseOpenGymExport('PK\u0003\u0004\u0014\u0000\u0000\u0000opengym-backup.json')).toEqual({ ok: false, error: 'zip' })
  })
})
