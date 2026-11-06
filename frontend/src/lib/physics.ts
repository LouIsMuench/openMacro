/**
 * Motion physics for gestures and transitions, after Apple's "Designing Fluid Interfaces":
 * springs described by damping ratio + response, momentum projection, rubber-banding and a velocity
 * tracker. Pure functions (time is passed in), so everything is unit-testable.
 */

/** Spring in Apple's designer terms: `damping` 1 = no overshoot, < 1 = bounce; `response` ≈ seconds to reach the target. */
export interface SpringParams {
  damping: number
  response: number
}

export const SPRINGS = {
  /** Default for anything that moves without momentum: critically damped, no overshoot. */
  default: { damping: 1, response: 0.35 },
  /** Sheets settling after a drag: snappy, still no bounce. */
  sheet: { damping: 1, response: 0.3 },
  /** Only after a flick (momentum): a little overshoot feels physical. */
  flick: { damping: 0.8, response: 0.3 },
} as const satisfies Record<string, SpringParams>

export interface SpringState {
  x: number
  v: number
}

/**
 * Advances a unit-mass spring towards `target` by `dt` seconds (semi-implicit Euler in small sub-steps,
 * stable for any frame time). Velocity is carried, so re-targeting mid-flight stays continuous.
 */
export function stepSpring({ x, v }: SpringState, target: number, { damping, response }: SpringParams, dt: number): SpringState {
  const k = ((2 * Math.PI) / response) ** 2 // stiffness
  const c = (4 * Math.PI * damping) / response // damping coefficient
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
  const h = dt / steps
  for (let i = 0; i < steps; i++) {
    const a = -k * (x - target) - c * v
    v += a * h
    x += v * h
  }
  return { x, v }
}

/** Close enough to stop animating (sub-pixel and nearly still). */
export const isSettled = ({ x, v }: SpringState, target: number, epsilon = 0.5) => Math.abs(x - target) < epsilon && Math.abs(v) < 20

/**
 * Where a flick would come to rest (Apple's projection, scroll-like deceleration).
 * `decelerationRate` 0.998 ≈ normal scrolling, 0.99 ≈ snappier.
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

/** Progressive resistance past a boundary: the further out, the less the element follows. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

/** Keeps the last ~100 ms of pointer samples and reports the release velocity (px/s). */
export class VelocityTracker {
  private samples: { t: number; x: number }[] = []
  constructor(private windowMs = 100) {}

  add(x: number, t: number) {
    this.samples.push({ x, t })
    while (this.samples.length > 2 && t - this.samples[0].t > this.windowMs) this.samples.shift()
  }

  velocity(): number {
    const s = this.samples
    if (s.length < 2) return 0
    const first = s[0],
      last = s[s.length - 1]
    const dt = last.t - first.t
    return dt > 0 ? ((last.x - first.x) / dt) * 1000 : 0
  }

  reset() {
    this.samples = []
  }
}
