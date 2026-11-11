import { isSettled, SPRINGS, stepSpring, type SpringParams } from '../lib/physics'

export const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Light haptic tick for meaningful commits (snap, delete, drop). No-op where unsupported. */
export const haptic = (ms = 8) => {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* ignore */
  }
}

/**
 * One animated number driven by a spring on requestAnimationFrame. Interruptible by design: `set()`
 * tracks a finger 1:1, `to()` springs from the *current* value and velocity, `stop()` freezes in place.
 * With "reduce motion" it jumps straight to the target. Every `to()` reaches its end state even when frames
 * stop coming (background tab, throttled WebView): after SETTLE_FALLBACK_MS a timer finishes it.
 */
export const SETTLE_FALLBACK_MS = 700

export class SpringValue {
  x: number
  v = 0
  private raf = 0
  private fallback: ReturnType<typeof setTimeout> | 0 = 0

  constructor(
    initial: number,
    private readonly render: (x: number) => void,
  ) {
    this.x = initial
  }

  /** Follow the finger exactly (no animation). */
  set(x: number) {
    this.stop()
    this.x = x
    this.v = 0
    this.render(x)
  }

  to(target: number, { velocity, params = SPRINGS.default, onRest }: { velocity?: number; params?: SpringParams; onRest?(): void } = {}) {
    this.stop()
    if (velocity != null) this.v = velocity
    if (prefersReducedMotion()) {
      this.x = target
      this.v = 0
      this.render(target)
      onRest?.()
      return
    }
    let last = performance.now()
    const finish = () => {
      this.stop()
      this.x = target
      this.v = 0
      this.render(target)
      onRest?.()
    }
    this.fallback = setTimeout(finish, SETTLE_FALLBACK_MS)
    const tick = (now: number) => {
      const dt = Math.min(0.064, Math.max(0, (now - last) / 1000))
      last = now
      const s = stepSpring({ x: this.x, v: this.v }, target, params, dt)
      if (isSettled(s, target)) {
        finish()
        return
      }
      this.x = s.x
      this.v = s.v
      this.render(s.x)
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
    if (this.fallback) clearTimeout(this.fallback)
    this.fallback = 0
  }

  get animating() {
    return this.raf !== 0
  }
}
