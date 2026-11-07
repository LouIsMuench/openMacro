import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay, type AppData } from './appState'
import { mergeHealthData } from './healthImport'
import type { OpenGymParsedData } from './opengym'
import { mergeOpenGymDataset } from './opengymMerge'

const base = (): AppData =>
  initFromOnboarding(
    createEmptyData(),
    { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 82, activity: 'moderate', goalRatePctPerWeek: -0.5, date: '2026-11-01' },
    1,
  )

const og = (partial: Partial<OpenGymParsedData>): OpenGymParsedData => ({
  weights: [],
  workouts: [],
  skipped: { invalidDate: 0, invalidValue: 0, unknownUnit: 0, duplicateWeights: 0, duplicateWorkouts: 0 },
  ...partial,
})

describe('mergeOpenGymDataset: weigh-ins', () => {
  it('keeps every weight you entered yourself and fills the empty days', () => {
    let data = base() // onboarding weight on 2026-11-01 counts as entered by hand
    data = upsertDay(data, '2026-11-03', { scaleWeight: 81.5 })
    const before = structuredClone(data)
    const { data: out, summary } = mergeOpenGymDataset(
      data,
      og({
        weights: [
          { date: '2026-11-01', kg: 90 },
          { date: '2026-11-02', kg: 81.8 },
          { date: '2026-11-03', kg: 70 },
        ],
      }),
      5,
    )
    expect(out.days['2026-11-01'].scaleWeight).toBe(before.days['2026-11-01'].scaleWeight)
    expect(out.days['2026-11-01'].sources).toBeUndefined()
    expect(out.days['2026-11-03'].scaleWeight).toBe(81.5)
    expect(out.days['2026-11-02']).toMatchObject({ scaleWeight: 81.8, sources: { scaleWeight: 'opengym' } })
    expect(summary).toMatchObject({ weightsAdded: 1, weightsSkipped: 2, weightsUnchanged: 0 })
    expect(out.updatedAt).toBe(5)
    expect(data).toEqual(before) // input not mutated
  })

  it('keeps other imports as readings and replaces its own earlier import', () => {
    let data = base()
    data = mergeHealthData(data, { weights: [{ time: '2026-11-04T07:00:00', kg: 81.2 }] }).data
    data = mergeOpenGymDataset(data, og({ weights: [{ date: '2026-11-05', kg: 81 }] })).data
    const { data: out, summary } = mergeOpenGymDataset(
      data,
      og({
        weights: [
          { date: '2026-11-04', kg: 81.4 },
          { date: '2026-11-05', kg: 80.9 },
        ],
      }),
    )
    // Both imports are kept as readings of the day; the day value is the first of the day (Health Connect, 07:00).
    expect(out.days['2026-11-04']).toMatchObject({ scaleWeight: 81.2, sources: { scaleWeight: 'health' } })
    expect(out.days['2026-11-04'].weighIns?.map((r) => [r.src, r.kg])).toEqual([
      ['health', 81.2],
      ['opengym', 81.4],
    ])
    expect(out.days['2026-11-05'].scaleWeight).toBe(80.9)
    expect(summary.weightsAdded).toBe(2)
  })

  it('a manual edit of an imported weight makes it yours: the next import keeps it', () => {
    let data = mergeOpenGymDataset(base(), og({ weights: [{ date: '2026-11-02', kg: 81.8 }] })).data
    data = upsertDay(data, '2026-11-02', { scaleWeight: 81.6 })
    expect(data.days['2026-11-02'].sources).toBeUndefined()
    const { data: out, summary } = mergeOpenGymDataset(data, og({ weights: [{ date: '2026-11-02', kg: 81.8 }] }))
    expect(out.days['2026-11-02'].scaleWeight).toBe(81.6)
    expect(summary.weightsSkipped).toBe(1)
  })

  it('Health Connect no longer treats an OpenGym weight as yours', () => {
    const data = mergeOpenGymDataset(base(), og({ weights: [{ date: '2026-11-02', kg: 81.8 }] })).data
    const { data: out } = mergeHealthData(data, { weights: [{ time: '2026-11-02T07:00:00', kg: 81.7 }] })
    expect(out.days['2026-11-02']).toMatchObject({ scaleWeight: 81.7, sources: { scaleWeight: 'health' } })
  })

  it('an earlier first weigh-in moves the start date; other days and data stay as they are', () => {
    const data = base()
    const { data: out } = mergeOpenGymDataset(data, og({ weights: [{ date: '2026-10-20', kg: 83 }] }))
    expect(out.startDate).toBe('2026-10-20')
    expect(out.targets).toBe(data.targets)
    expect(out.settings).toBe(data.settings)
    expect(out.foodLogs).toBe(data.foodLogs)
  })
})

describe('mergeOpenGymDataset: workouts', () => {
  const sessions = og({
    workouts: [
      { date: '2026-11-02', volumeKg: 5000, durationSeconds: 3600, exercisesCount: 5, muscleGroups: ['chest', 'triceps'] },
      { date: '2026-11-02', volumeKg: 1200, durationSeconds: null, exercisesCount: 2, muscleGroups: ['triceps', 'core'] },
      { date: '2026-11-04', volumeKg: null, durationSeconds: 1800, exercisesCount: null, muscleGroups: [] },
    ],
  })

  it('adds the sessions of a day up into its workout summary without touching its weight', () => {
    const data = upsertDay(base(), '2026-11-02', { scaleWeight: 81.5, steps: 9000 })
    const { data: out, summary } = mergeOpenGymDataset(data, sessions)
    expect(out.days['2026-11-02']).toMatchObject({
      scaleWeight: 81.5,
      steps: 9000,
      workoutSummary: { sessions: 2, volumeKg: 6200, durationSeconds: 3600, exercisesCount: 7, muscleGroups: ['chest', 'triceps', 'core'], source: 'opengym' },
    })
    expect(out.days['2026-11-02'].sources).toBeUndefined()
    expect(out.days['2026-11-04'].workoutSummary).toEqual({
      sessions: 1,
      volumeKg: null,
      durationSeconds: 1800,
      exercisesCount: null,
      muscleGroups: [],
      source: 'opengym',
    })
    expect(out.days['2026-11-04'].scaleWeight).toBeNull()
    expect(out.startDate).toBe(data.startDate) // workouts alone never move the start date
    expect(summary).toMatchObject({ workoutsAdded: 3, workoutDays: 2, weightsAdded: 0 })
  })

  it('importing the same file twice changes nothing the second time', () => {
    const first = mergeOpenGymDataset(base(), og({ ...sessions, weights: [{ date: '2026-11-03', kg: 81 }] }), 1)
    const second = mergeOpenGymDataset(first.data, og({ ...sessions, weights: [{ date: '2026-11-03', kg: 81 }] }), 2)
    expect(second.changed).toBe(false)
    expect(second.data).toBe(first.data)
    expect(second.summary).toEqual({ weightsAdded: 0, weightsSkipped: 0, weightsUnchanged: 1, workoutsAdded: 0, workoutDays: 0 })
  })
})
