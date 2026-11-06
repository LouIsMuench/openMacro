import { describe, expect, it } from 'vitest'
import { isSettled, project, rubberband, SPRINGS, stepSpring, VelocityTracker, type SpringParams } from './physics'

function run(params: SpringParams, from = 0, to = 100, v = 0, seconds = 2, fps = 60) {
  let s = { x: from, v }
  let max = -Infinity
  let settledAt: number | null = null
  for (let i = 1; i <= seconds * fps; i++) {
    s = stepSpring(s, to, params, 1 / fps)
    max = Math.max(max, s.x)
    if (settledAt == null && isSettled(s, to)) settledAt = i / fps
  }
  return { s, max, settledAt }
}

describe('springs (damping ratio + response)', () => {
  it('critically damped springs settle without overshoot', () => {
    const r = run(SPRINGS.default)
    expect(r.max).toBeLessThanOrEqual(100.0001)
    expect(r.s.x).toBeCloseTo(100, 3)
    expect(r.settledAt).not.toBeNull()
    expect(r.settledAt!).toBeLessThan(0.8)
  })

  it('under-damped springs overshoot (only for flicks)', () => {
    expect(run(SPRINGS.flick).max).toBeGreaterThan(100.5)
  })

  it('a lower response settles faster', () => {
    expect(run({ damping: 1, response: 0.2 }).settledAt!).toBeLessThan(run({ damping: 1, response: 0.5 }).settledAt!)
  })

  it('carries the initial velocity (handoff from the finger)', () => {
    const still = stepSpring({ x: 0, v: 0 }, 100, SPRINGS.default, 1 / 60)
    const thrown = stepSpring({ x: 0, v: 2000 }, 100, SPRINGS.default, 1 / 60)
    expect(thrown.x).toBeGreaterThan(still.x)
  })

  it('is stable for long frames (sub-steps)', () => {
    const s = stepSpring({ x: 0, v: 0 }, 100, SPRINGS.sheet, 0.5)
    expect(Number.isFinite(s.x)).toBe(true)
    expect(Math.abs(s.x - 100)).toBeLessThan(10)
  })
})

describe('momentum, boundaries, velocity', () => {
  it('projects where a flick comes to rest', () => {
    expect(project(1000)).toBeCloseTo(499, 0) // 1 px/ms with normal deceleration
    expect(project(-1000, 0.99)).toBeCloseTo(-99, 0)
    expect(project(0)).toBe(0)
  })

  it('rubber-bands progressively', () => {
    const a = rubberband(50, 300),
      b = rubberband(200, 300)
    expect(a).toBeLessThan(50)
    expect(b).toBeLessThan(200)
    expect(b - a).toBeLessThan(150) // resistance grows
    expect(rubberband(-50, 300)).toBeCloseTo(-a, 6)
  })

  it('tracks release velocity over the last 100 ms', () => {
    const t = new VelocityTracker()
    t.add(0, 0)
    t.add(10, 16)
    t.add(20, 32)
    t.add(30, 48)
    expect(t.velocity()).toBeCloseTo(625, 0)
    t.add(30, 300) // finger held still, old samples drop out
    expect(Math.abs(t.velocity())).toBeLessThan(150)
    t.reset()
    expect(t.velocity()).toBe(0)
  })
})
