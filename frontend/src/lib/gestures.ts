import { project, rubberband } from './physics'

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

/**
 * Decision at release: by where the flick is *going* (momentum projection), and only in the direction
 * the finger was moving — flicking back cancels even when the card is already far out.
 */
export function swipeRelease(dx: number, velocity: number, width: number): SwipeAction | null {
  if (dx !== 0 && velocity !== 0 && Math.sign(velocity) !== Math.sign(dx) && Math.abs(velocity) > 200) return null
  return swipeAction(dx + project(velocity, 0.99), width)
}

/** Card offset while swiping: 1:1 up to 45 % of the width, then rubber-banding. */
export function swipeOffset(dx: number, width: number): number {
  const limit = width * 0.45
  if (Math.abs(dx) <= limit) return dx
  return Math.sign(dx) * (limit + rubberband(Math.abs(dx) - limit, width))
}

/**
 * Horizontal swipe across the food log (not on an entry): next / previous day. A clearly horizontal move of at
 * least `threshold` px; left = next day (+1), right = previous day (−1), otherwise 0.
 */
export function daySwipe(dx: number, dy: number, threshold = 70): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return 0
  return dx < 0 ? 1 : -1
}
