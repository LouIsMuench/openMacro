/** Optional water tracking (off by default): ml per day, a daily goal, quick steps. Pure helpers. */
export const DEFAULT_WATER_GOAL_ML = 2500
export const WATER_STEP_ML = 250

/** New day total after adding (or removing, negative) `deltaMl`; never below 0, null when 0. */
export function addWater(current: number | null | undefined, deltaMl: number): number | null {
  const next = Math.max(0, Math.round((current ?? 0) + deltaMl))
  return next > 0 ? next : null
}

/** Share of the goal, 0..1 for the bar (shown neutrally, may be exceeded). */
export const waterFraction = (ml: number | null | undefined, goalMl: number) => (goalMl > 0 ? Math.min(1, Math.max(0, (ml ?? 0) / goalMl)) : 0)
