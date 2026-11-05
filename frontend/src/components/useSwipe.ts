import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { lockAxis, swipeAction, swipeOffset, type SwipeAction } from '../lib/gestures'

/**
 * Horizontal swipe on a card (touch or mouse). Vertical movement stays a normal scroll: the card uses
 * `touch-action: pan-y`, and a gesture only becomes a swipe once it is clearly sideways (lib/gestures).
 */
export function useSwipe(onAction: (action: SwipeAction) => void, enabled: boolean) {
  const [dx, setDx] = useState(0)
  const g = useRef<{ x: number; y: number; id: number; axis: 'x' | 'y' | null; width: number } | null>(null)
  const swiped = useRef(false)

  const reset = () => {
    g.current = null
    setDx(0)
  }

  return {
    offset: dx,
    /** Swipe direction while moving (for the hint behind the card). */
    direction: dx < 0 ? ('left' as const) : dx > 0 ? ('right' as const) : null,
    handlers: {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return
        g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null, width: e.currentTarget.offsetWidth }
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        const s = g.current
        if (!s || e.pointerId !== s.id) return
        if (!enabled) return reset() // a long-press drag took over
        const mx = e.clientX - s.x, my = e.clientY - s.y
        if (!s.axis) {
          s.axis = lockAxis(mx, my)
          if (s.axis === 'x') e.currentTarget.setPointerCapture?.(e.pointerId)
        }
        if (s.axis === 'x') setDx(swipeOffset(mx, s.width))
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        const s = g.current
        if (!s || e.pointerId !== s.id) return
        if (s.axis === 'x') {
          swiped.current = true // the click after a swipe must not open the entry
          const action = swipeAction(e.clientX - s.x, s.width)
          reset()
          if (action) onAction(action)
        } else reset()
      },
      onPointerCancel: reset,
    },
    /** True once after a swipe — use to ignore the click it produces. */
    consumeSwipe: () => {
      const v = swiped.current
      swiped.current = false
      return v
    },
  }
}
