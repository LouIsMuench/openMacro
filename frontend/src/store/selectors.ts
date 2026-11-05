import { useMemo } from 'react'
import { deriveSeries, type DerivedSeries } from '../lib/appState'
import type { MacroTargets } from '../lib/coachedProgram'
import { todayISO } from '../lib/dates'
import { sumNutrients } from '../lib/foodLog'
import { currentTargets, latestBasis } from '../lib/progress'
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
  const key = [s.days, s.settings, s.targets, s.startDate, s.initialTdee, s.initialTrendWeight, today]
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
