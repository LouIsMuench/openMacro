import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { lockAxis, swipeOffset, swipeRelease, type SwipeAction } from '../lib/gestures'
import { SPRINGS, VelocityTracker } from '../lib/physics'
import { haptic, SpringValue } from './motion'

/**
 * Horizontal swipe on a card (touch or mouse), physically: the card tracks the finger 1:1 (respecting
 * where it was grabbed), rubber-bands past the limit, and at release the decision follows the flick.
 * Delete throws the card out with the finger's velocity; otherwise it springs home. Vertical movement
 * stays a normal scroll (`touch-action: pan-y` + axis lock). Writes the transform directly — no
 * re-render per frame.
 */
export function useSwipe<T extends HTMLElement = HTMLDivElement>(
  onAction: (action: SwipeAction) => void,
  enabled: boolean,
  { reveal }: { reveal?: number } = {},
) {
  const card = useRef<T | null>(null)
  const [direction, setDirection] = useState<'left' | 'right' | null>(null)
  // Two-stage delete ([X-01]): a left swipe up to `reveal` px snaps open and shows a delete button behind the card;
  // only a swipe across more than 60 % of the width deletes at once.
  const [revealed, setRevealed] = useState(false)
  const raw = useRef(0)
  const dir = useRef<'left' | 'right' | null>(null)
  const g = useRef<{ x: number; y: number; id: number; axis: 'x' | 'y' | null; width: number; from: number } | null>(null)
  const swiped = useRef(false)
  const tracker = useRef(new VelocityTracker())
  const spring = useRef<SpringValue | null>(null)

  const render = (x: number) => {
    if (card.current) card.current.style.transform = Math.abs(x) < 0.5 ? '' : `translate3d(${x}px, 0, 0)`
    const d = x < -0.5 ? 'left' : x > 0.5 ? 'right' : null
    if (d !== dir.current) {
      dir.current = d
      setDirection(d)
    }
  }
  spring.current ??= new SpringValue(0, render)
  useEffect(() => () => spring.current?.stop(), [])

  const home = (velocity = 0) => {
    setRevealed(false)
    spring.current!.to(0, { velocity, params: Math.abs(velocity) > 600 ? SPRINGS.flick : SPRINGS.default })
  }

  // While open, a tap anywhere else closes it again.
  useEffect(() => {
    if (!revealed) return
    const onDown = (e: PointerEvent) => {
      const li = card.current?.parentElement
      if (li && e.target instanceof Node && li.contains(e.target)) return
      home()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  })

  return {
    ref: card,
    direction,
    revealed,
    /** Closes an opened card (springs home). */
    close: () => home(),
    handlers: {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return
        const s = spring.current!
        s.stop() // grab it mid-flight, from where it is
        g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null, width: e.currentTarget.offsetWidth, from: s.x }
        tracker.current.reset()
        tracker.current.add(s.x, e.timeStamp)
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        const st = g.current
        if (!st || e.pointerId !== st.id) return
        if (!enabled) {
          g.current = null // a long-press drag took over
          home()
          return
        }
        const mx = e.clientX - st.x,
          my = e.clientY - st.y
        if (!st.axis) {
          st.axis = lockAxis(mx, my)
          if (st.axis === 'x') e.currentTarget.setPointerCapture?.(e.pointerId)
        }
        if (st.axis !== 'x') return
        raw.current = st.from + mx
        const x = swipeOffset(st.from + mx, st.width)
        spring.current!.set(x)
        tracker.current.add(x, e.timeStamp)
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        const st = g.current
        g.current = null
        if (!st || e.pointerId !== st.id) return
        if (st.axis !== 'x') {
          if (Math.abs(spring.current!.x) > 0.5) home()
          return
        }
        swiped.current = true // the click after a swipe must not open the entry
        const s = spring.current!
        const v = tracker.current.velocity()
        const action = swipeRelease(s.x, v, st.width)
        if (reveal && s.x < 0) {
          if (raw.current <= -0.6 * st.width) {
            haptic()
            setRevealed(false)
            s.to(-st.width * 1.1, { velocity: Math.min(v, -800), params: SPRINGS.sheet, onRest: () => onAction('delete') })
          } else if (action === 'delete' || s.x < -reveal / 2) {
            setRevealed(true)
            s.to(-reveal, { velocity: v, params: SPRINGS.default })
          } else home(v)
          return
        }
        if (action === 'delete') {
          haptic()
          s.to(-st.width * 1.1, { velocity: Math.min(v, -800), params: SPRINGS.sheet, onRest: () => onAction('delete') })
        } else {
          if (action) haptic()
          home(v)
          if (action) onAction(action)
        }
      },
      onPointerCancel: () => {
        g.current = null
        home()
      },
    },
    /** True once after a swipe — use to ignore the click it produces. */
    consumeSwipe: () => {
      const v = swiped.current
      swiped.current = false
      return v
    },
  }
}
