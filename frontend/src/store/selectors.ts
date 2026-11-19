import { t } from '../i18n'
import { useMemo } from 'react'
import { deriveSeries, type DerivedSeries } from '../lib/appState'
import type { MacroTargets } from '../lib/coachedProgram'
import { todayISO } from '../lib/dates'
import { formatDate } from '../lib/format'
import { sumNutrients } from '../lib/foodLog'
import { projectGoalDate, type GoalProjection } from '../lib/goalPlan'
import { currentTargets, latestBasis } from '../lib/progress'
import { targetsForDate, type ProgramSettings } from '../lib/program'
import type { ISODate } from '../lib/types'
import { selectData, useStore, type StoreState } from './useStore'

export function useDayLogs(date: ISODate) {
  const foodLogs = useStore((s) => s.foodLogs)
  return useMemo(() => foodLogs.filter((l) => l.date === date), [foodLogs, date])
}

export function useDayTotals(date: ISODate) {
  const logs = useDayLogs(date)
  return useMemo(() => sumNutrients(logs), [logs])
}

export interface Derived {
  series: DerivedSeries
  targets: MacroTargets | null
  /** Latest expenditure + trend weight (check-in basis). */
  basis: { tdee: number; trendWeight: number } | null
}

let memo: { key: unknown[]; value: Derived } | null = null

/**
 * Trend weight, expenditure and targets, computed once per data change and shared by every component.
 * (Each hook used to run its own `deriveSeries` — ~20 runs over the whole history per change on the dashboard.)
 * Returns the same object while its inputs are unchanged, so it is safe as a zustand selector.
 */
export function selectDerived(s: StoreState, today: ISODate = todayISO()): Derived {
  // Only the settings that deriveSeries / currentTargets read: theme, journal hours, backup and sync times … must not
  // trigger a recomputation over the whole history.
  const { algorithm, goalRatePctPerWeek, proteinGPerKg, fatCalorieShare, dietBreak, manualTargets } = s.settings
  const settingsKey = [algorithm, goalRatePctPerWeek, proteinGPerKg, fatCalorieShare, dietBreak, manualTargets]
  const key = [s.days, ...settingsKey, s.targets, s.startDate, s.initialTdee, s.initialTrendWeight, today]
  if (memo && memo.key.length === key.length && memo.key.every((k, i) => k === key[i])) return memo.value
  const data = selectData(s)
  const series = deriveSeries(data, today)
  const value = { series, targets: currentTargets(data, today, series), basis: latestBasis(series) }
  memo = { key, value }
  return value
}

/** Trend weight + expenditure series from the start date through today. */
export const useSeries = () => useStore((s) => selectDerived(s).series)

/** Current coached targets (check-in targets, else derived from expenditure + trend). */
export const useTargets = () => useStore((s) => selectDerived(s).targets)

/** Latest expenditure + trend weight, the basis of check-ins. */
export const useBasis = () => useStore((s) => selectDerived(s).basis)

/** Context for nutrient reference values: calorie target, sex (from the profile) and current trend weight. */
export function useNutrientContext() {
  const targets = useTargets()
  const basis = useBasis()
  const sex = useStore((s) => s.settings.referenceSex ?? s.profile?.sex ?? null)
  return useMemo(
    () => ({ ctx: { kcal: targets?.kcal ?? 2000, sex: sex ?? ('male' as const), weightKg: basis?.trendWeight ?? null }, sexKnown: sex != null }),
    [targets, basis, sex],
  )
}

/** When the open goal's goal weight is reached at the planned rate (null without a goal or trend weight). */
export function useGoalProjection(): { projection: GoalProjection; goalWeight: number | null; trendWeight: number } | null {
  const basis = useBasis()
  const goal = useStore((s) => s.goals.at(-1))
  return useMemo(() => {
    if (!basis || !goal) return null
    return {
      projection: projectGoalDate(basis.trendWeight, goal.rate, goal.goalWeight, todayISO()),
      goalWeight: goal.goalWeight,
      trendWeight: basis.trendWeight,
    }
  }, [basis, goal])
}

/** Short text for a goal projection, e.g. "≈ Feb 14, 2027" (or the status when there is no date). */
export function projectionText(p: GoalProjection): string | null {
  switch (p.status) {
    case 'on-track':
      // Date only: every place that shows it already names the goal (card title, "Goal 84 kg" label …).
      return t('≈ {date}', { date: formatDate(p.date, 'medium') })
    case 'reached':
      return t('Goal weight reached')
    case 'wrong-direction':
      return t('Rate points away from the goal weight')
    default:
      return null
  }
}

/** Targets for one date: the coached targets, shifted by the custom program's weekday offsets (5.4). */
export const selectDayTargets = (targets: MacroTargets | null, program: ProgramSettings | undefined, date: ISODate): MacroTargets | null =>
  targets ? targetsForDate(targets, program, date) : null

/** Hook form of selectDayTargets. */
export function useDayTargets(date: ISODate): MacroTargets | null {
  const targets = useTargets()
  const program = useStore((s) => s.settings.program)
  return useMemo(() => selectDayTargets(targets, program, date), [targets, program, date])
}

/** Function form of useDayTargets for lists of dates (week strips). */
export function useTargetsFor(): (date: ISODate) => MacroTargets | null {
  const targets = useTargets()
  const program = useStore((s) => s.settings.program)
  return useMemo(() => (date: ISODate) => selectDayTargets(targets, program, date), [targets, program])
}
