import { emptyDay, type AppData } from './appState'
import { localDate } from './healthImport'
import type { DayLog, ISODate, WorkoutSummary } from './types'

/**
 * Workouts from the phone's health store (Health Connect on Android, Apple Health on iOS) → one
 * `workoutSummary` per day. This is how openGym's trainings arrive without any export: openGym writes each
 * finished workout there, openMacro reads them back (other apps' runs, rides … too).
 *
 * Rules:
 * - A day's workouts are added up (sessions, duration, energy, kinds). Volume, exercise count and muscle groups
 *   are not in the health store; they come only from the openGym backup file.
 * - A summary from the openGym file has more detail and is never replaced by a health-store one.
 * - Within the synced window, a health summary whose workouts are gone from the store is removed again
 *   (deleted in the source app). Days outside the window are left alone.
 */

export interface HealthWorkout {
  /** ISO timestamps (with zone) as the health store reports them. */
  start: string
  end: string
  durationSeconds?: number | null
  kind?: string
  energyKcal?: number | null
  /** Health Connect / HealthKit id, to drop duplicates within one read. */
  id?: string
}

export interface WorkoutChanges {
  /** Days with a new or changed summary. */
  days: number
  /** Days with an openGym file summary, left as they are. */
  keptFromFile: number
  /** Health summaries removed because their workouts are gone. */
  removed: number
}

const MAX_SECONDS = 24 * 3600

function durationOf(w: HealthWorkout): number | null {
  if (w.durationSeconds != null && Number.isFinite(w.durationSeconds) && w.durationSeconds > 0) return w.durationSeconds
  const s = Date.parse(w.start)
  const e = Date.parse(w.end)
  return Number.isFinite(s) && Number.isFinite(e) && e > s ? (e - s) / 1000 : null
}

/** One day's health workouts as a summary. */
export function summarizeHealthWorkouts(list: HealthWorkout[]): WorkoutSummary {
  const durations = list.map(durationOf).filter((d): d is number => d != null && d <= MAX_SECONDS)
  const energies = list.map((w) => w.energyKcal).filter((e): e is number => e != null && Number.isFinite(e) && e > 0)
  return {
    sessions: list.length,
    volumeKg: null,
    durationSeconds: durations.length ? Math.round(durations.reduce((a, d) => a + d, 0)) : null,
    exercisesCount: null,
    muscleGroups: [],
    kinds: [...new Set(list.map((w) => w.kind).filter((k): k is string => !!k && k !== 'other'))],
    energyKcal: energies.length ? Math.round(energies.reduce((a, e) => a + e, 0)) : null,
    source: 'health',
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Merges the workouts read for the window [from, to] (local days, inclusive) into the data.
 * Returns the same `data` object when nothing changed.
 */
export function mergeHealthWorkouts(
  data: AppData,
  workouts: HealthWorkout[],
  window: { from: ISODate; to: ISODate },
  now = Date.now(),
): { data: AppData; changes: WorkoutChanges } {
  const changes: WorkoutChanges = { days: 0, keptFromFile: 0, removed: 0 }
  const byDay = new Map<ISODate, HealthWorkout[]>()
  const seen = new Set<string>()
  for (const w of workouts) {
    if (w.id) {
      if (seen.has(w.id)) continue
      seen.add(w.id)
    }
    if (Number.isNaN(Date.parse(w.start))) continue
    const date = localDate(w.start)
    if (date < window.from || date > window.to) continue
    byDay.set(date, [...(byDay.get(date) ?? []), w])
  }

  const days: Record<ISODate, DayLog> = { ...data.days }
  for (const [date, list] of byDay) {
    const day = days[date] ?? emptyDay(date)
    if (day.workoutSummary?.source === 'opengym') {
      changes.keptFromFile++
      continue
    }
    const next = summarizeHealthWorkouts(list)
    if (day.workoutSummary && same(day.workoutSummary, next)) continue
    days[date] = { ...day, workoutSummary: next }
    changes.days++
  }
  // Workouts deleted in the source app: drop their health summary (only inside the window that was read).
  for (const [date, day] of Object.entries(data.days)) {
    if (date < window.from || date > window.to || byDay.has(date) || day.workoutSummary?.source !== 'health') continue
    const { workoutSummary: _gone, ...rest } = day
    days[date] = rest
    changes.removed++
  }

  const changed = changes.days + changes.removed > 0
  return { data: changed ? { ...data, days, updatedAt: now } : data, changes }
}
