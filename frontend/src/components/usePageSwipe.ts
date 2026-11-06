import { type RefObject, useEffect, useRef } from 'react'
import { lockAxis, pageRelease } from '../lib/gestures'
import { VelocityTracker } from '../lib/physics'
import { haptic, SpringValue } from './motion'

/** Fast, no bounce: pages slide, they don't wobble. */
const PAGE_SPRING = { damping: 1, response: 0.28 }

/**
 * Horizontal paging (food log days, the week strip). The gesture is read on `surface`, which stays put, and moves
 * `content` inside it — so a page can be grabbed again anywhere while it is still sliding. It follows the finger 1:1 once the
 * gesture is clearly sideways, fading slightly as it leaves. At release the flick decides (pageRelease): the page
 * slides out with the finger's velocity, the next one takes over at the halfway point and slides in from the
 * opposite side, carrying the same speed; otherwise it springs home. Grabbing it mid-flight continues from where
 * it is. Vertical movement stays a normal scroll. Writes transform/opacity directly — no re-render per frame.
 *
 * Touch only: native non-passive listeners, so a horizontal drag can stop the page from scrolling vertically.
 * Touches starting inside `exclude` (e.g. entry cards with their own swipe actions) are ignored.
 */
export function usePageSwipe(
  surface: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  { onPage, disabled = false, exclude }: { onPage(dir: 1 | -1): void; disabled?: boolean; exclude?: string },
) {
  const opts = useRef({ onPage, disabled, exclude })
  opts.current = { onPage, disabled, exclude }

  useEffect(() => {
    const area = surface.current,
      el = content.current
    if (!area || !el) return
    let width = 1
    /** While a page leaves: its direction; the swap to the next page happens halfway out. */
    let leaving: 1 | -1 | 0 = 0
    let g: { x: number; y: number; from: number; axis: 'x' | 'y' | null } | null = null
    const tracker = new VelocityTracker()

    const render = (x: number) => {
      const d = Math.abs(x)
      el.style.transform = d < 0.5 ? '' : `translate3d(${x}px, 0, 0)`
      el.style.opacity = d < 0.5 ? '' : String(1 - 0.65 * Math.min(1, d / (width * 0.5)))
      if (leaving && x * -leaving >= width * 0.5) queueMicrotask(swap) // after this frame's tick returns
    }
    const s = new SpringValue(0, render)

    /** The next page takes over at the mirrored position and slides in, keeping the velocity. */
    function swap() {
      const dir = leaving
      if (!dir) return
      leaving = 0
      const v = s.v
      s.stop()
      opts.current.onPage(dir)
      s.x += dir * width
      render(s.x)
      s.to(0, { velocity: v, params: PAGE_SPRING })
    }

    const start = (e: TouchEvent) => {
      const o = opts.current
      const target = e.target as HTMLElement
      if (o.disabled || e.touches.length !== 1 || (o.exclude && target.closest?.(o.exclude))) {
        g = null
        return
      }
      if (leaving) swap() // grabbed while leaving: the next page is already on its way in
      s.stop() // catch it mid-flight, from where it is
      width = area.offsetWidth || window.innerWidth
      const t = e.touches[0]
      g = { x: t.clientX, y: t.clientY, from: s.x, axis: null }
      tracker.reset()
      tracker.add(s.x, e.timeStamp)
    }

    const move = (e: TouchEvent) => {
      if (!g) return
      if (opts.current.disabled) {
        g = null // a long-press drag took over
        s.to(0, { params: PAGE_SPRING })
        return
      }
      const t = e.touches[0]
      const mx = t.clientX - g.x,
        my = t.clientY - g.y
      if (!g.axis) {
        g.axis = lockAxis(mx, my)
        if (g.axis === 'y') {
          g = null
          if (Math.abs(s.x) > 0.5) s.to(0, { params: PAGE_SPRING })
          return
        }
        if (!g.axis) return
      }
      if (e.cancelable) e.preventDefault() // sideways now: no vertical scroll underneath
      const x = g.from + mx
      s.set(x)
      tracker.add(x, e.timeStamp)
    }

    const end = () => {
      const st = g
      g = null
      if (!st) return
      if (st.axis !== 'x') {
        if (Math.abs(s.x) > 0.5) s.to(0, { params: PAGE_SPRING })
        return
      }
      const v = tracker.velocity()
      const dir = pageRelease(s.x, v, width)
      if (!dir) {
        s.to(0, { velocity: v, params: PAGE_SPRING })
        return
      }
      haptic()
      leaving = dir
      if (s.x * -dir >= width * 0.5) swap()
      else s.to(-dir * width, { velocity: Math.sign(-dir) * Math.max(Math.abs(v), 900), params: PAGE_SPRING })
    }

    area.addEventListener('touchstart', start, { passive: true })
    area.addEventListener('touchmove', move, { passive: false })
    area.addEventListener('touchend', end)
    area.addEventListener('touchcancel', end)
    return () => {
      s.stop()
      area.removeEventListener('touchstart', start)
      area.removeEventListener('touchmove', move)
      area.removeEventListener('touchend', end)
      area.removeEventListener('touchcancel', end)
      el.style.transform = ''
      el.style.opacity = ''
    }
  }, [surface, content])
}
