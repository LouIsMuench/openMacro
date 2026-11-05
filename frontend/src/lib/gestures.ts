/** Pure decisions for swipe gestures on timeline entries (kept out of the component for testing). */

/** Movement (px) before a gesture commits to a direction. */
export const LOCK_DISTANCE = 10

/**
 * Locks a gesture to horizontal ("x") or vertical ("y") once it has moved far enough. Horizontal needs
 * a clearly sideways movement, so scrolling the timeline never turns into a swipe.
 */
export function lockAxis(dx: number, dy: number): 'x' | 'y' | null {
  if (Math.hypot(dx, dy) < LOCK_DISTANCE) return null
  return Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y'
}

export type SwipeAction = 'delete' | 'copy'

/** What releasing a horizontal swipe does: far enough left → delete, right → copy, else nothing. */
export function swipeAction(dx: number, width: number): SwipeAction | null {
  const threshold = Math.min(120, Math.max(72, width * 0.3))
  if (dx <= -threshold) return 'delete'
  if (dx >= threshold) return 'copy'
  return null
}

/** Card offset while swiping: follows the finger, with resistance past the threshold. */
export function swipeOffset(dx: number, width: number): number {
  const limit = width * 0.45
  if (Math.abs(dx) <= limit) return dx
  return Math.sign(dx) * (limit + (Math.abs(dx) - limit) * 0.25)
}
