import type { ISODate } from './types'

/**
 * openGym backup → weigh-ins and workout sessions. Pure and offline: the file is read in the browser,
 * nothing is sent anywhere. Never throws — bad input gives `{ ok: false, error }`, bad entries are
 * skipped and counted.
 *
 * openGym (github.com/DuarteSantos8/openGym, AGPL — only its file format is read here, no code is used) writes its
 * whole app state as the backup ("Export backup (JSON)", `opengym-backup[-YYYY-MM-DD].json`):
 *
 *   { unit: 'kg' | 'lb',                       ← every weight in the state is in this unit
 *     bodyweight: [{ d: 'YYYY-MM-DD', w, t, src?, ins?: [{ id, at: 'HH:MM', w, t }] }],
 *                                              ← one entry per day; `w` is the day's value
 *     workouts: [{ id, d: 'YYYY-MM-DD', start?: ms, end?: ms, name, vol?,
 *                  entries: [{ id: exerciseId, sets: [{ w, r, done?, phase? | warmup? }] }] }],
 *     customEx, routines, deleted, … }         ← not needed here
 *
 * The zip variant ("with photos & videos") is not read: it holds the same JSON plus media.
 * Muscle groups are not part of the backup (only exercise ids, resolved through openGym's own catalogue),
 * so they stay empty unless a session carries `muscleGroups` itself.
 *
 * A simpler, generic shape is accepted too (field names in brackets are alternatives):
 *   { weights [weightLogs, weighIns, bodyWeights]: [{ date [day, timestamp, time], weight [kg, weightKg, value], unit? }],
 *     workouts [sessions, …]: [{ id?, date [startedAt, start], totalVolume?, durationSeconds? [durationMinutes],
 *       exercisesCount?, muscleGroups?, exercises?, unit? }] }
 *
 * Dates: a plain "YYYY-MM-DD" is taken as the calendar day it names (no time-zone shift); openGym's `d`
 * already is the local day. A timestamp (ISO string with zone, or epoch seconds/milliseconds) becomes the
 * calendar day in `timeZone` (default: this device), so a workout at 23:30 stays on that day.
 */

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }

/** One day of openGym's `bodyweight` list. */
export interface OpenGymWeightLog {
  d: string
  /** The day's value, in the profile unit. */
  w: number
  t?: number
  src?: string
  ins?: { id: string; at: string | null; w: number; t: number; src?: string }[]
}

export interface OpenGymSet {
  w?: number
  r?: number
  done?: boolean
  phase?: string
  warmup?: boolean
}

/** One logged workout of openGym's `workouts` list. */
export interface OpenGymWorkoutSession {
  id: string
  d: string
  start?: number
  end?: number
  name?: string
  /** Volume without warm-up sets, in the profile unit. */
  vol?: number
  entries: { id: string; sets: OpenGymSet[] }[]
}

export interface OpenGymExportPayload {
  unit?: 'kg' | 'lb'
  bodyweight?: OpenGymWeightLog[]
  workouts?: OpenGymWorkoutSession[]
}

export interface OpenGymWeight {
  date: ISODate
  kg: number
}

export interface OpenGymWorkout {
  date: ISODate
  /** kg; null when the export has neither a total nor sets to add up. */
  volumeKg: number | null
  durationSeconds: number | null
  exercisesCount: number | null
  muscleGroups: string[]
}

export interface OpenGymParsedData {
  /** One per day, sorted by date. */
  weights: OpenGymWeight[]
  /** Sessions sorted by date (several per day possible). */
  workouts: OpenGymWorkout[]
  /** Entries left out, for the preview. */
  skipped: { invalidDate: number; invalidValue: number; unknownUnit: number; duplicateWeights: number; duplicateWorkouts: number }
}

/** Machine-readable reasons; the UI translates them. */
export type OpenGymError = 'empty' | 'invalid-json' | 'zip' | 'not-opengym' | 'no-data'

export interface ParseOptions {
  /** IANA time zone for timestamps (default: the device's). */
  timeZone?: string
}

const LB_TO_KG = 0.45359237
const MIN_KG = 20
const MAX_KG = 400
const WEIGHT_KEYS = ['bodyweight', 'weights', 'weightLogs', 'weighIns', 'bodyWeights']
const WORKOUT_KEYS = ['workouts', 'sessions', 'workoutSessions', 'workoutLogs']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}
const pick = (o: Record<string, unknown>, keys: string[]): unknown => {
  for (const k of keys) if (o[k] != null) return o[k]
  return undefined
}
const listOf = (o: Record<string, unknown>, keys: string[]): unknown[] | null => {
  for (const k of keys) if (Array.isArray(o[k])) return o[k] as unknown[]
  return null
}
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits

/** 'kg' factor for a unit string; null for units we don't know (the entry is skipped, not guessed). */
function unitFactor(unit: unknown): number | null {
  if (unit == null || unit === '') return 1
  if (typeof unit !== 'string') return null
  const u = unit.trim().toLowerCase()
  if (u === 'kg' || u === 'kgs' || u === 'kilogram' || u === 'kilograms') return 1
  if (u === 'lb' || u === 'lbs' || u === 'pound' || u === 'pounds') return LB_TO_KG
  return null
}

const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function validCalendarDate(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && y >= 1900 && y <= 2200
}

/** Calendar day of an instant in a time zone ('en-CA' formats as YYYY-MM-DD). */
function dayInZone(ms: number, timeZone?: string): ISODate | null {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)) as ISODate
  } catch {
    return null // unknown time zone
  }
}

/** Calendar day and (for timestamps) the instant, or null when the value is not a usable date. */
export function toDay(value: unknown, timeZone?: string): { date: ISODate; at: number | null } | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null
    const ms = value < 1e11 ? value * 1000 : value // seconds or milliseconds since 1970
    const date = dayInZone(ms, timeZone)
    return date ? { date, at: ms } : null
  }
  if (typeof value !== 'string') return null
  const s = value.trim()
  const plain = PLAIN_DATE.exec(s)
  if (plain) return validCalendarDate(+plain[1], +plain[2], +plain[3]) ? { date: s as ISODate, at: null } : null
  // Timestamp: must start with a valid calendar date and contain a time.
  const head = /^(\d{4})-(\d{2})-(\d{2})[T ]\d{2}:\d{2}/.exec(s)
  if (!head || !validCalendarDate(+head[1], +head[2], +head[3])) return null
  const ms = Date.parse(s.replace(' ', 'T'))
  if (Number.isNaN(ms)) return null
  // Without zone designator the time is local wall-clock time: its calendar day is the one written.
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) return { date: `${head[1]}-${head[2]}-${head[3]}` as ISODate, at: ms }
  const date = dayInZone(ms, timeZone)
  return date ? { date, at: ms } : null
}

/** An instant in ms from epoch seconds/ms or an ISO timestamp (null for a plain date or junk). */
const instant = (v: unknown): number | null => (v == null ? null : (toDay(v, 'UTC')?.at ?? null))

const isWarmup = (set: Record<string, unknown>) => set.phase === 'warmup' || set.warmup === true
/** A set that counts: not a warm-up, and not explicitly left undone. */
const counts = (set: unknown): set is Record<string, unknown> => isObj(set) && !isWarmup(set) && set.done !== false

function setVolume(sets: unknown[], factor: number): number | null {
  let total = 0
  let any = false
  for (const set of sets) {
    if (!counts(set)) continue
    const w = num(pick(set, ['w', 'weight', 'kg', 'load']))
    const reps = num(pick(set, ['r', 'reps']))
    if (w != null && reps != null && w >= 0 && reps >= 0) {
      total += w * factor * reps
      any = true
    }
  }
  return any ? total : null
}

export function parseOpenGymExport(raw: string | object | null | undefined, { timeZone }: ParseOptions = {}): Result<OpenGymParsedData, OpenGymError> {
  let root: unknown = raw
  if (raw == null) return { ok: false, error: 'empty' }
  if (typeof raw === 'string') {
    if (!raw.trim()) return { ok: false, error: 'empty' }
    if (raw.startsWith('PK\u0003\u0004')) return { ok: false, error: 'zip' }
    try {
      root = JSON.parse(raw.replace(/^﻿/, ''))
    } catch {
      return { ok: false, error: 'invalid-json' }
    }
  }
  // Some backups wrap the content: { data: {...} } / { state: {...} }.
  if (isObj(root) && !listOf(root, WEIGHT_KEYS) && !listOf(root, WORKOUT_KEYS)) {
    const inner = pick(root, ['data', 'state', 'backup'])
    if (isObj(inner)) root = inner
  }
  if (!isObj(root)) return { ok: false, error: 'not-opengym' }
  const weightList = listOf(root, WEIGHT_KEYS)
  const workoutList = listOf(root, WORKOUT_KEYS)
  if (!weightList && !workoutList) return { ok: false, error: 'not-opengym' }

  const skipped = { invalidDate: 0, invalidValue: 0, unknownUnit: 0, duplicateWeights: 0, duplicateWorkouts: 0 }
  const rootUnit = root.unit ?? root.weightUnit

  // Weigh-ins: one per day. openGym already keeps one entry per day (its `w` is the day's value as the
  // profile chose: first, average or last reading); for other files the earliest timed one wins.
  const byDay = new Map<ISODate, { kg: number; at: number | null }>()
  for (const item of weightList ?? []) {
    if (!isObj(item)) {
      skipped.invalidValue++
      continue
    }
    const day = toDay(pick(item, ['d', 'date', 'day', 'timestamp', 'time', 'loggedAt']), timeZone)
    if (!day) {
      skipped.invalidDate++
      continue
    }
    const factor = unitFactor(item.unit ?? rootUnit)
    if (factor == null) {
      skipped.unknownUnit++
      continue
    }
    let value = num(pick(item, ['w', 'weight', 'kg', 'weightKg', 'value']))
    if (value == null && Array.isArray(item.ins)) value = num(item.ins.find(isObj)?.w)
    const kg = value == null ? null : round(value * factor, 2)
    if (kg == null || kg < MIN_KG || kg > MAX_KG) {
      skipped.invalidValue++
      continue
    }
    const prev = byDay.get(day.date)
    if (prev) {
      skipped.duplicateWeights++
      if (!(day.at != null && prev.at != null && day.at < prev.at)) continue
    }
    byDay.set(day.date, { kg, at: day.at })
  }

  const workouts: OpenGymWorkout[] = []
  const seenIds = new Set<string>()
  for (const item of workoutList ?? []) {
    if (!isObj(item)) {
      skipped.invalidValue++
      continue
    }
    const day = toDay(pick(item, ['d', 'date', 'startedAt', 'start', 'startTime', 'timestamp']), timeZone)
    if (!day) {
      skipped.invalidDate++
      continue
    }
    if (item.id != null) {
      const id = String(item.id)
      if (seenIds.has(id)) {
        skipped.duplicateWorkouts++
        continue
      }
      seenIds.add(id)
    }
    const factor = unitFactor(item.unit ?? rootUnit)
    if (factor == null) {
      skipped.unknownUnit++
      continue
    }
    const exercises = (Array.isArray(item.entries) ? item.entries : Array.isArray(item.exercises) ? item.exercises : []).filter(isObj)
    const setsOf = (e: Record<string, unknown>) => (Array.isArray(e.sets) ? e.sets : [])

    let volumeKg = num(pick(item, ['vol', 'totalVolume', 'volume', 'volumeKg']))
    if (volumeKg != null) volumeKg = volumeKg >= 0 ? volumeKg * factor : null
    if (volumeKg == null && exercises.length) volumeKg = setVolume(exercises.flatMap(setsOf), factor)

    let durationSeconds = num(item.durationSeconds)
    if (durationSeconds == null) {
      const minutes = num(item.durationMinutes)
      if (minutes != null) durationSeconds = minutes * 60
    }
    if (durationSeconds == null) {
      const start = instant(pick(item, ['start', 'startedAt', 'startTime'])) ?? day.at
      const end = instant(pick(item, ['end', 'endedAt', 'endTime']))
      if (start != null && end != null) durationSeconds = (end - start) / 1000
    }
    if (durationSeconds != null && (durationSeconds <= 0 || durationSeconds > 24 * 3600)) durationSeconds = null

    let exercisesCount = num(item.exercisesCount)
    if (exercisesCount == null && exercises.length) {
      // Exercises with at least one set that counts; files without sets count every exercise.
      const withSets = exercises.filter((e) => setsOf(e).length > 0)
      exercisesCount = withSets.length ? withSets.filter((e) => setsOf(e).some(counts)).length : exercises.length
    }
    if (exercisesCount != null && exercisesCount < 0) exercisesCount = null

    const groups = Array.isArray(item.muscleGroups)
      ? item.muscleGroups
      : exercises.flatMap((e) => (Array.isArray(e.muscleGroups) ? e.muscleGroups : [e.muscleGroup]))
    const muscleGroups = [...new Set(groups.filter((g): g is string => typeof g === 'string' && g.trim() !== '').map((g) => g.trim()))]

    workouts.push({
      date: day.date,
      volumeKg: volumeKg == null ? null : Math.round(volumeKg),
      durationSeconds: durationSeconds == null ? null : Math.round(durationSeconds),
      exercisesCount: exercisesCount == null ? null : Math.round(exercisesCount),
      muscleGroups,
    })
  }

  const weights = [...byDay].map(([date, w]) => ({ date, kg: w.kg })).sort((a, b) => a.date.localeCompare(b.date))
  workouts.sort((a, b) => a.date.localeCompare(b.date))
  if (!weights.length && !workouts.length) return { ok: false, error: 'no-data' }
  return { ok: true, value: { weights, workouts, skipped } }
}
