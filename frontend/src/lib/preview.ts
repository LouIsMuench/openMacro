import { buildDayGrid, emptyDay, type AppData } from './appState'
import type { ISODate } from './types'
import { computeTrendWeight } from './weightTrend'

/**
 * Trend weight on `date` now and if `kg` were saved for that day (same grid and EWMA as the engine), up to `end`.
 * For "Trend afterwards" in the weight sheet; `kg` null = without a weigh-in that day.
 */
export function previewTrend(data: Pick<AppData, 'days' | 'startDate' | 'initialTrendWeight'>, date: ISODate, kg: number | null, end: ISODate) {
  const trendAt = (d: Pick<AppData, 'days' | 'startDate'>) => {
    const grid = buildDayGrid(d, end < date ? date : end)
    const trend = computeTrendWeight(
      grid.map((x) => x.scaleWeight),
      { initialTrend: data.initialTrendWeight },
    )
    const i = grid.findIndex((x) => x.date === date)
    return i < 0 ? null : trend[i]
  }
  const before = trendAt(data)
  const day = { ...(data.days[date] ?? emptyDay(date)), scaleWeight: kg }
  const startDate = !data.startDate || date < data.startDate ? date : data.startDate
  const after = trendAt({ days: { ...data.days, [date]: day }, startDate })
  return { before, after }
}
