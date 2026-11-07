import { readingsOf, replaceSourceReadings } from './weighIns'
import { emptyDay, type AppData } from './appState'
import type { OpenGymParsedData, OpenGymWorkout } from './opengym'
import type { DayLog, ISODate, WorkoutSummary } from './types'

/**
 * Adds an OpenGym export to the app data without touching anything you entered yourself.
 *
 * - Weigh-ins: each day value becomes that day's openGym reading (lib/weighIns). A day with a weight you typed
 *   keeps it as its value (the openGym reading is kept beside it); otherwise the day value is picked from all
 *   imported readings (first of the day by default), marked with its source. Editing it by hand makes it yours.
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
  let touched = 0
  const mode = data.settings?.weightDaily

  // Each openGym day value becomes that day's openGym reading (replacing an earlier one). Your own readings
  // keep deciding the day value; other imports (Health Connect) stay beside it (lib/weighIns).
  for (const w of og.weights) {
    const day = days[w.date] ?? emptyDay(w.date)
    const own = readingsOf(day).some((r) => !r.src)
    const next = replaceSourceReadings(day, 'opengym', [{ at: null, kg: w.kg }], mode)
    const same =
      next.scaleWeight === day.scaleWeight &&
      JSON.stringify(readingsOf(next)) === JSON.stringify(readingsOf(day)) &&
      next.sources?.scaleWeight === day.sources?.scaleWeight
    if (own) summary.weightsSkipped++
    else if (same) summary.weightsUnchanged++
    else summary.weightsAdded++
    if (same) continue
    days[w.date] = next
    touched++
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

  const changed = touched + summary.workoutDays > 0
  return { data: changed ? { ...data, days, startDate, updatedAt: now } : data, summary, changed }
}
