import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay, type AppData } from './appState'
import { mergeHealthWorkouts, summarizeHealthWorkouts, type HealthWorkout } from './healthWorkouts'
import { mergeOpenGymDataset } from './opengymMerge'

const base = (): AppData =>
  initFromOnboarding(
    createEmptyData(),
    { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 82, activity: 'moderate', goalRatePctPerWeek: 0, date: '2026-11-01' },
    1,
  )

// Local times (no zone) so the day is the same in every test time zone.
const w = (date: string, from: string, to: string, extra: Partial<HealthWorkout> = {}): HealthWorkout => ({
  start: new Date(`${date}T${from}:00`).toISOString(),
  end: new Date(`${date}T${to}:00`).toISOString(),
  kind: 'strengthTraining',
  ...extra,
})
const window = { from: '2026-11-01', to: '2026-11-07' }

describe('summarizeHealthWorkouts', () => {
  it('adds up a day: sessions, duration, energy and kinds', () => {
    expect(
      summarizeHealthWorkouts([
        w('2026-11-02', '18:00', '19:05', { energyKcal: 320 }),
        w('2026-11-02', '07:00', '07:30', { kind: 'running', durationSeconds: 1700 }),
        w('2026-11-02', '12:00', '12:10', { kind: 'other' }),
      ]),
    ).toEqual({
      sessions: 3,
      volumeKg: null,
      durationSeconds: 3900 + 1700 + 600,
      exercisesCount: null,
      muscleGroups: [],
      kinds: ['strengthTraining', 'running'],
      energyKcal: 320,
      source: 'health',
    })
  })
})

describe('mergeHealthWorkouts', () => {
  it('stores one summary per local day and leaves weights, food and targets alone', () => {
    const data = upsertDay(base(), '2026-11-02', { scaleWeight: 81.5 })
    const { data: out, changes } = mergeHealthWorkouts(data, [w('2026-11-02', '18:00', '19:00'), w('2026-11-04', '17:00', '17:45')], window, 9)
    expect(out.days['2026-11-02']).toMatchObject({ scaleWeight: 81.5, workoutSummary: { sessions: 1, durationSeconds: 3600, source: 'health' } })
    expect(out.days['2026-11-04'].workoutSummary?.durationSeconds).toBe(2700)
    expect(out.days['2026-11-04'].scaleWeight).toBeNull()
    expect(out.targets).toBe(data.targets)
    expect(out.foodLogs).toBe(data.foodLogs)
    expect(out.updatedAt).toBe(9)
    expect(changes).toEqual({ days: 2, keptFromFile: 0, removed: 0 })
  })

  it('is idempotent and drops duplicates of the same record', () => {
    const list = [w('2026-11-02', '18:00', '19:00', { id: 'a' }), w('2026-11-02', '18:00', '19:00', { id: 'a' })]
    const first = mergeHealthWorkouts(base(), list, window).data
    expect(first.days['2026-11-02'].workoutSummary?.sessions).toBe(1)
    const second = mergeHealthWorkouts(first, list, window)
    expect(second.data).toBe(first)
    expect(second.changes.days).toBe(0)
  })

  it('never replaces the more detailed summary from the openGym file', () => {
    const fromFile = mergeOpenGymDataset(base(), {
      weights: [],
      workouts: [{ date: '2026-11-02', volumeKg: 5000, durationSeconds: 3600, exercisesCount: 5, muscleGroups: [] }],
      skipped: { invalidDate: 0, invalidValue: 0, unknownUnit: 0, duplicateWeights: 0, duplicateWorkouts: 0 },
    }).data
    const { data: out, changes } = mergeHealthWorkouts(fromFile, [w('2026-11-02', '18:00', '19:00')], window)
    expect(out.days['2026-11-02'].workoutSummary).toMatchObject({ source: 'opengym', volumeKg: 5000 })
    expect(changes.keptFromFile).toBe(1)
  })

  it('removes a health summary whose workouts were deleted, but only inside the window read', () => {
    let data = mergeHealthWorkouts(base(), [w('2026-11-02', '18:00', '19:00')], window).data
    data = mergeHealthWorkouts(data, [w('2026-10-20', '18:00', '19:00')], { from: '2026-10-15', to: '2026-10-25' }).data
    const { data: out, changes } = mergeHealthWorkouts(data, [], window)
    expect(out.days['2026-11-02'].workoutSummary).toBeUndefined()
    expect(out.days['2026-10-20'].workoutSummary?.source).toBe('health') // outside the window: untouched
    expect(changes.removed).toBe(1)
  })

  it('ignores workouts outside the window and broken timestamps', () => {
    const { data: out, changes } = mergeHealthWorkouts(base(), [w('2026-12-01', '18:00', '19:00'), { start: 'nope', end: 'nope' }], window)
    expect(changes.days).toBe(0)
    expect(out.days['2026-12-01']).toBeUndefined()
  })
})
