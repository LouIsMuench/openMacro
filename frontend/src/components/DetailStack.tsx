import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { lockAxis } from '../lib/gestures'
import { project, VelocityTracker } from '../lib/physics'
import type { Detail } from '../store/useUI'
import { useUI } from '../store/useUI'
import { haptic, prefersReducedMotion, SpringValue } from './motion'

/** Like a sheet settling: fast, no bounce. */
const PUSH = { damping: 1, response: 0.32 }
const widthOf = (el: HTMLElement | null) => el?.offsetWidth || window.innerWidth
/** Touches starting on these keep their own horizontal gestures (chart scrubbing, sliders, scrollers, fields). */
const OWN_GESTURE = 'svg, input, select, textarea, [role="slider"], .overflow-x-auto, [data-noswipe]'

/**
 * Detail pages as a push navigation: a page slides in from the right over the current screen and leaves the way it
 * came. A sideways drag to the right anywhere on the page (outside charts, sliders and scrollers) pulls it back
 * 1:1, with the screen below showing through; the flick decides whether it closes. Interruptible: a page that is
 * still sliding can be grabbed. With "reduce motion" pages simply appear and disappear.
 *
 * The screen below is only mounted while it can be seen (during a slide or a drag), so it never doubles as a
 * second, hidden page.
 */
export function DetailStack({ detail, renderDetail, main }: { detail: Detail; renderDetail(d: Exclude<Detail, null>): ReactNode; main: ReactNode }) {
  const [shown, setShown] = useState<Detail>(detail)
  const [under, setUnder] = useState(false)
  const layer = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const pending = useRef<'open' | null>(null)

  const spring = useRef<SpringValue | null>(null)
  spring.current ??= new SpringValue(0, (x) => {
    if (layer.current) layer.current.style.transform = x < 0.5 ? '' : `translate3d(${x}px, 0, 0)`
    // The scrim token carries its own alpha (as behind sheets); the slide only fades it in and out.
    if (scrim.current) scrim.current.style.opacity = String(1 - Math.min(1, x / widthOf(layer.current)))
  })
  useEffect(() => () => spring.current?.stop(), [])

  // Store → stack: open, swap (nested pages) or close.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reacts to the store's page only
  useLayoutEffect(() => {
    const s = spring.current!
    if (detail && !shown) {
      setShown(detail)
      if (prefersReducedMotion()) return
      pending.current = 'open'
      setUnder(true)
    } else if (detail && shown && detail !== shown) {
      s.set(0)
      setUnder(false)
      setShown(detail)
      if (layer.current) layer.current.scrollTop = 0
    } else if (!detail && shown) {
      if (prefersReducedMotion() || s.x >= widthOf(layer.current) - 1) {
        s.set(0)
        setUnder(false)
        setShown(null)
        return
      }
      setUnder(true)
      s.to(widthOf(layer.current), {
        params: PUSH,
        onRest: () => {
          s.set(0)
          setUnder(false)
          setShown(null)
        },
      })
    }
  }, [detail])

  // A page that just mounted starts off-screen and slides in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the shown page changes
  useLayoutEffect(() => {
    if (pending.current !== 'open' || !layer.current) return
    pending.current = null
    const s = spring.current!
    s.set(widthOf(layer.current))
    s.to(0, { params: PUSH, onRest: () => setUnder(false) })
  }, [shown])

  // Drag back: native listeners so a sideways drag can stop vertical scrolling.
  useEffect(() => {
    const el = layer.current
    if (!el || !shown) return
    const s = spring.current!
    const tracker = new VelocityTracker()
    let g: { x: number; y: number; from: number; axis: 'x' | 'y' | null } | null = null
    const start = (e: TouchEvent) => {
      const target = e.target as HTMLElement
      if (e.touches.length !== 1 || target.closest?.(OWN_GESTURE) || prefersReducedMotion()) {
        g = null
        return
      }
      s.stop()
      g = { x: e.touches[0].clientX, y: e.touches[0].clientY, from: s.x, axis: null }
      tracker.reset()
      tracker.add(s.x, e.timeStamp)
    }
    const move = (e: TouchEvent) => {
      if (!g) return
      const dx = e.touches[0].clientX - g.x,
        dy = e.touches[0].clientY - g.y
      if (!g.axis) {
        g.axis = lockAxis(dx, dy)
        if (g.axis === 'y' || (g.axis === 'x' && dx < 0 && g.from < 0.5)) {
          g = null
          return
        }
        if (!g.axis) return
        setUnder(true)
      }
      if (e.cancelable) e.preventDefault()
      const x = Math.max(0, g.from + dx)
      s.set(x)
      tracker.add(x, e.timeStamp)
    }
    const end = () => {
      const st = g
      g = null
      if (st?.axis !== 'x') return
      const v = tracker.velocity()
      const w = widthOf(el)
      const close = v > -150 && s.x + project(v, 0.99) > w * 0.35
      if (close) {
        haptic()
        s.to(w, { velocity: Math.max(v, 600), params: PUSH, onRest: () => useUI.getState().closeDetail() })
      } else s.to(0, { velocity: v, params: PUSH, onRest: () => setUnder(false) })
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [shown])

  return (
    <>
      {(!shown || under) && (
        <div inert={shown ? true : undefined} aria-hidden={shown ? true : undefined}>
          {main}
        </div>
      )}
      {shown && (
        <>
          {under && <div ref={scrim} className="pointer-events-none fixed inset-0 z-[24] bg-scrim" style={{ opacity: 0 }} aria-hidden />}
          <div ref={layer} className="fixed inset-0 z-[25] overflow-y-auto overscroll-contain bg-bg will-change-transform" data-testid="detail-layer">
            {renderDetail(shown)}
          </div>
        </>
      )}
    </>
  )
}
