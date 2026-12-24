import { deriveSeries, type AppData, type CheckInRecord, type Settings } from './appState'
import { computeCoachedTargets, type MacroTargets } from './coachedProgram'
import { latestBasis } from './progress'
import { todayISO } from './dates'
import type { ISODate } from './types'
import { effectiveGoalRate, endDietBreakIfOver, startDietBreak } from './program'

/** Pure Coached Mode goal presets (rate = % body weight per week). */
export type GoalType = 'cut' | 'maintain' | 'bulk'
export const GOALS: Record<GoalType, { label: string; min: number; max: number; default: number; step: number }> = {
  cut: { label: 'Cut', min: -1.5, max: -0.1, default: -0.5, step: 0.05 },
  maintain: { label: 'Maintain', min: 0, max: 0, default: 0, step: 0 },
  bulk: { label: 'Bulk', min: 0.05, max: 1, default: 0.25, step: 0.05 },
}

export const goalTypeOf = (rate: number): GoalType => (rate < 0 ? 'cut' : rate > 0 ? 'bulk' : 'maintain')

export function clampGoalRate(type: GoalType, rate: number): number {
  const g = GOALS[type]
  return Math.round(Math.min(g.max, Math.max(g.min, rate)) * 100) / 100
}

/** Latest expenditure + trend weight the targets are based on. */
export function checkInBasis(data: AppData, today: ISODate): { tdee: number; trendWeight: number } | null {
  return latestBasis(deriveSeries(data, today))
}

/** Coached daily targets for a basis (expenditure + trend weight), the protein/fat preferences and a goal rate. */
export function coachedTargetsFor(
  basis: { tdee: number; trendWeight: number },
  settings: Pick<Settings, 'proteinGPerKg' | 'fatCalorieShare'>,
  rate: number,
): MacroTargets {
  return computeCoachedTargets({
    currentBaseTdee: basis.tdee,
    currentTrendWeight: basis.trendWeight,
    goalRatePctPerWeek: rate,
    proteinGPerKg: settings.proteinGPerKg,
    fatCalorieShare: settings.fatCalorieShare,
  })
}

/** Diet break: maintenance for `weeks` weeks, then back to the current rate (applied at the check-ins). */
export function startDietBreakOn(data: AppData, weeks: number, today: ISODate, now = Date.now()): AppData {
  if (data.settings.dietBreak) return data
  return { ...data, settings: { ...data.settings, dietBreak: startDietBreak(data.settings.goalRatePctPerWeek, weeks, today) }, updatedAt: now }
}

/** Ends a diet break early (the previous rate applies again from the next check-in). */
export function endDietBreak(data: AppData, now = Date.now()): AppData {
  if (!data.settings.dietBreak) return data
  return { ...data, settings: { ...data.settings, dietBreak: undefined }, updatedAt: now }
}

/**
 * A changed goal takes effect at once: the stored daily targets follow the new rate, on the same basis
 * (expenditure + trend weight) the check-in would use, so they match the budget the goal sheet shows. The check-in
 * countdown (`setOn`) and the history stay untouched; without stored targets they already follow the settings
 * (lib/progress currentTargets).
 */
export function retargetForGoal(data: AppData, today: ISODate): AppData {
  if (!data.targets || data.settings.manualTargets) return data
  const goalRate = effectiveGoalRate(data.settings.goalRatePctPerWeek, data.settings.dietBreak, today)
  // Only the rate moves the targets. A goal weight on its own changes nothing, and must not pull in the
  // expenditure drift since the last check-in.
  if (goalRate === data.targets.basisGoalRate) return data
  const basis = checkInBasis(data, today)
  if (!basis) return data
  const next = coachedTargetsFor(basis, data.settings, goalRate)
  return { ...data, targets: { ...data.targets, ...next, basisTdee: basis.tdee, basisTrendWeight: basis.trendWeight, basisGoalRate: goalRate } }
}

/** Starts a new goal phase: closes the open one at the current trend weight and sets the new rate. */
export function startGoal(data: AppData, { rate, goalWeight }: { rate: number; goalWeight: number | null }, today: ISODate, now = Date.now()): AppData {
  const current = checkInBasis(data, today)?.trendWeight
  const goals = data.goals.map((g) => (g.end == null ? { ...g, end: today, ...(current != null ? { endWeight: current } : {}) } : g))
  const startWeight = current ?? data.goals.at(-1)?.startWeight ?? 0
  return retargetForGoal(
    {
      ...data,
      goals: [...goals, { start: today, end: null, startWeight, rate, goalWeight }],
      settings: { ...data.settings, goalRatePctPerWeek: rate },
      updatedAt: now,
    },
    today,
  )
}

/** The goal phase that is still running, if there is one. Every other goal has already ended. */
export function openGoalIndex(goals: AppData['goals']): number {
  let idx = -1
  goals.forEach((g, i) => {
    if (g.end == null) idx = i
  })
  return idx
}

/** Edits the open goal phase in place (rate / goal weight) without starting a new phase. */
export function editCurrentGoal(data: AppData, patch: { rate?: number; goalWeight?: number | null }, today: ISODate = todayISO(), now = Date.now()): AppData {
  const idx = openGoalIndex(data.goals)
  // No open phase (only reachable through an import, a sync or an edited backup): changing the rate alone would
  // leave a target no goal backs, so the edit does nothing. Starting a phase is "New goal".
  if (idx < 0) return data
  const goals = data.goals.map((g, i) => (i === idx ? { ...g, ...patch } : g))
  return retargetForGoal(
    {
      ...data,
      goals,
      settings: patch.rate != null ? { ...data.settings, goalRatePctPerWeek: patch.rate } : data.settings,
      updatedAt: now,
    },
    today,
  )
}

export interface CheckInPreview {
  basis: { tdee: number; trendWeight: number }
  /** Rate the new targets use: 0 during a diet break, the resume rate once it is over. */
  goalRate: number
  /** The new daily targets, exactly as "Apply" stores them. */
  targets: MacroTargets
  /** Settings after the check-in (draft applied, an expired diet break ended). */
  settings: Settings
  /** "Before" of the check-in record (a second run on one day keeps that day's original). */
  before: CheckInRecord['before']
  prevBasis: CheckInRecord['prevBasis']
}

const macros = (x: MacroTargets) => ({ kcal: x.kcal, proteinG: x.proteinG, fatG: x.fatG, carbsG: x.carbsG })

/**
 * What the check-in would store, without storing it. `draft` = settings not saved yet (the program sheet), previewed
 * as if saved first. During a diet break the rate is 0 (maintenance); from its end date on, the resume rate.
 * `basis`: an already computed `checkInBasis(data, today)` (saves the series computation); omitted, it is computed here.
 */
export function previewCheckIn(
  data: AppData,
  today: ISODate,
  draft?: Partial<Settings> | null,
  basis: CheckInPreview['basis'] | null = checkInBasis(data, today),
): CheckInPreview | null {
  if (!basis) return null
  const merged = draft ? { ...data.settings, ...draft } : data.settings
  const over = endDietBreakIfOver(merged.dietBreak, today)
  const settings = over ? { ...merged, goalRatePctPerWeek: over.rate, dietBreak: undefined } : merged
  const goalRate = effectiveGoalRate(settings.goalRatePctPerWeek, settings.dietBreak, today)
  // Running the check-in twice on one day keeps that day's original "before".
  const sameDay = data.checkIns.at(-1)?.date === today ? data.checkIns.at(-1)! : null
  const prev = data.targets
  return {
    basis,
    goalRate,
    targets: coachedTargetsFor(basis, settings, goalRate),
    settings,
    before: sameDay ? sameDay.before : prev ? macros(prev) : null,
    prevBasis: sameDay ? sameDay.prevBasis : prev ? { tdee: prev.basisTdee, trendWeight: prev.basisTrendWeight, goalRate: prev.basisGoalRate } : null,
  }
}

/**
 * Weekly check-in: recompute the daily targets from the current expenditure and trend weight. During a diet
 * break the rate is 0 (maintenance); the first check-in after it returns to the previous rate.
 */
export function performCheckIn(input: AppData, today: ISODate, now = Date.now()): AppData {
  const p = previewCheckIn(input, today)
  if (!p) return input
  const { basis, goalRate, targets: t } = p
  const data = { ...input, settings: p.settings }
  const record: CheckInRecord = {
    date: today,
    before: p.before,
    after: macros(t),
    prevBasis: p.prevBasis,
    basis: { tdee: basis.tdee, trendWeight: basis.trendWeight, goalRate },
  }
  return {
    ...data,
    targets: { ...t, setOn: today, basisTdee: basis.tdee, basisTrendWeight: basis.trendWeight, basisGoalRate: goalRate },
    checkIns: [...data.checkIns.filter((c) => c.date !== today), record].sort((a, b) => a.date.localeCompare(b.date)),
    updatedAt: now,
  }
}

/**
 * Declines a program update: the targets stay as they are and the countdown starts over, so the next check-in
 * comes in a week. Nothing is added to the check-in history.
 */
export function declineCheckIn(data: AppData, today: ISODate, now = Date.now()): AppData {
  if (!data.targets) return data
  return { ...data, targets: { ...data.targets, setOn: today }, updatedAt: now }
}
