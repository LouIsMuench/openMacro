/** Pure layout decisions for the hourly food log. */

export type TimelineRow = { kind: 'hour'; hour: number } | { kind: 'gap'; from: number; to: number; hours: number[] }

/**
 * Runs of at least `minRun` empty hours become one row ("13:00 – 17:00 · empty"). Only hours before `before`
 * collapse (today: the current hour, so the hours ahead stay open for planning; past days: all). `open` lists
 * hours that must stay visible (an expanded run, a drag target …).
 */
export function collapseEmptyHours(
  hours: number[],
  filled: Set<number>,
  { before = 24, minRun = 3, open = new Set<number>() }: { before?: number; minRun?: number; open?: Set<number> } = {},
): TimelineRow[] {
  const rows: TimelineRow[] = []
  let run: number[] = []
  const flush = () => {
    if (run.length >= minRun) rows.push({ kind: 'gap', from: run[0], to: run.at(-1)!, hours: run })
    else for (const h of run) rows.push({ kind: 'hour', hour: h })
    run = []
  }
  for (const h of hours) {
    const collapsible = !filled.has(h) && h < before && !open.has(h)
    // Only consecutive hours form a run.
    if (collapsible && (run.length === 0 || run.at(-1)! + 1 === h)) {
      run.push(h)
      continue
    }
    flush()
    if (collapsible) run.push(h)
    else rows.push({ kind: 'hour', hour: h })
  }
  flush()
  return rows
}

/** Hours that stay open before "now" on today's log (13:46 → everything empty before 11:00 folds). */
export const OPEN_HOURS_BEFORE_NOW = 2

/**
 * Up to which hour empty hours fold: past days all of them, future days none, today everything that ended more than
 * {@link OPEN_HOURS_BEFORE_NOW} hours before the current hour.
 */
export function foldBefore(date: string, today: string, nowHour: number): number {
  if (date < today) return 24
  if (date > today) return 0
  return Math.max(0, nowHour - OPEN_HOURS_BEFORE_NOW)
}
