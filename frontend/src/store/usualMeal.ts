import { useMemo } from 'react'
import { t } from '../i18n'
import { entryFromFood, hourToTime } from '../lib/foodLog'
import { usualMealAt, type Suggestion, type UsualMeal } from '../lib/suggestions'
import type { ISODate } from '../lib/types'
import { undoable } from './undo'
import { newId, useStore } from './useStore'

/** The usual meal at one of `hours` (first that has one), recomputed when the log or catalog changes. */
export function useUsualMeal(date: ISODate, hours: number[]): UsualMeal | null {
  const logs = useStore((s) => s.foodLogs)
  const foods = useStore((s) => s.foods)
  const key = hours.join(',')
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `hours`
  return useMemo(() => {
    for (const h of hours) {
      const m = usualMealAt(logs, foods, date, h)
      if (m) return m
    }
    return null
  }, [logs, foods, date, key])
}

/** Logs the usual meal at its hour on `date` (undo in the toast). */
export function logUsualMeal(meal: UsualMeal, date: ISODate) {
  const time = hourToTime(meal.hour)
  const { copyFoodLogs, addFoodLogs } = useStore.getState()
  undoable(t('Logged at {time}', { time }), () => {
    // Same hour as yesterday: keep each entry's own time (08:05, 08:40 …).
    if (meal.source === 'yesterday') copyFoodLogs(meal.copyIds, date)
    else addFoodLogs(meal.foods.map((f) => entryFromFood(f.food, f.qty, date, time, newId(), f.portion)))
  })
}

/** Logs one suggested food with its usual amount. */
export function logSuggestion(s: Suggestion, date: ISODate, hour: number) {
  const time = hourToTime(hour)
  undoable(t('Logged at {time}', { time }), () => useStore.getState().addFoodLogs([entryFromFood(s.food, s.qty, date, time, newId(), s.portion)]))
}

/** "Oats, Milk +1" */
export const mealTitle = (m: UsualMeal) => (m.names.length > 2 ? `${m.names.slice(0, 2).join(', ')} +${m.names.length - 2}` : m.names.join(', '))
