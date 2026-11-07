import { emptyDay, type AppData } from './appState'
import type { OpenGymParsedData, OpenGymWorkout } from './opengym'
import type { DayLog, ISODate, WorkoutSummary } from './types'

/**
 * Adds an OpenGym export to the app data without touching anything you entered yourself.
 *
 * - Weigh-ins: a day with a weight you typed (no import marker in `sources`) keeps it. An empty day or a
 *   weight that came from an import (Health Connect, an earlier OpenGym import) gets the OpenGym value,
 *   marked `sources.scaleWeight = 'opengym'`. Editing it by hand later removes the marker.
 * - Workouts: all sessions of a day are added up into `days[date].workoutSummary` (replacing the summary of
 *   an earlier OpenGym import, so importing the same file twice changes nothing).
 * - Targets, food logs, goals and settings are never changed. An earlier first weigh-in moves the start date.
 *
 * Pure: the same call gives the dry-run preview (`summary`) and the data to store.
 */

export interface OpenGymMergeSummary {
  /** Weigh-ins newly set or changed. */
  weightsAdded: number
  /** Days where your own weight is kept (the OpenGym value is ignored). */
  weightsSkipped: number
  /** Weigh-ins already there with the same value. */
  weightsUnchanged: number
  /** Workout sessions stored on days whose summary is new or changed. */
  workoutsAdded: number
  /** Days with a new or changed workout summary. */
  workoutDays: number
}

export interface MergeResult {
  data: AppData
  summary: OpenGymMergeSummary
  changed: boolean
}

function summarize(sessions: OpenGymWorkout[]): WorkoutSummary {
  const sum = (vals: (number | null)[]) => (vals.some((v) => v != null) ? vals.reduce<number>((a, v) => a + (v ?? 0), 0) : null)
  return {
    sessions: sessions.length,
    volumeKg: sum(sessions.map((s) => s.volumeKg)),
    durationSeconds: sum(sessions.map((s) => s.durationSeconds)),
    exercisesCount: sum(sessions.map((s) => s.exercisesCount)),
    muscleGroups: [...new Set(sessions.flatMap((s) => s.muscleGroups))],
    source: 'opengym',
  }
}

const sameSummary = (a: WorkoutSummary | undefined, b: WorkoutSummary) => !!a && JSON.stringify(a) === JSON.stringify(b)

export function mergeOpenGymDataset(data: AppData, og: OpenGymParsedData, now = Date.now()): MergeResult {
  const days: Record<ISODate, DayLog> = { ...data.days }
  const summary: OpenGymMergeSummary = { weightsAdded: 0, weightsSkipped: 0, weightsUnchanged: 0, workoutsAdded: 0, workoutDays: 0 }
  let startDate = data.startDate

  for (const w of og.weights) {
    const day = days[w.date] ?? emptyDay(w.date)
    const manual = day.scaleWeight != null && day.sources?.scaleWeight == null
    if (manual) {
      summary.weightsSkipped++
      continue
    }
    if (day.scaleWeight === w.kg && day.sources?.scaleWeight === 'opengym') {
      summary.weightsUnchanged++
      continue
    }
    days[w.date] = { ...day, scaleWeight: w.kg, sources: { ...day.sources, scaleWeight: 'opengym' } }
    summary.weightsAdded++
    if (!startDate || w.date < startDate) startDate = w.date
  }

  const byDate = new Map<ISODate, OpenGymWorkout[]>()
  for (const s of og.workouts) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s])
  for (const [date, sessions] of byDate) {
    const day = days[date] ?? emptyDay(date)
    const next = summarize(sessions)
    if (sameSummary(day.workoutSummary, next)) continue
    days[date] = { ...day, workoutSummary: next }
    summary.workoutsAdded += sessions.length
    summary.workoutDays++
  }

  const changed = summary.weightsAdded + summary.workoutDays > 0
  return { data: changed ? { ...data, days, startDate, updatedAt: now } : data, summary, changed }
}
