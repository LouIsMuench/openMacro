import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

export interface DragState {
  id: string
  label: string
  fromHour: number
  /** Pointer position (viewport). */
  x: number
  y: number
  /** Hour slot under the pointer (`data-hour` attribute), if any. */
  hour: number | null
}

const LONG_PRESS_MS = 350
const MOVE_TOLERANCE = 8
const EDGE = 140

/** Hour slot under a viewport point: the nearest ancestor with `data-hour`. */
function hourAt(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-hour]')
  return el ? Number(el.dataset.hour) : null
}

/**
 * Long-press drag & drop for timeline entries, working with touch and mouse.
 * Before the long press fires, moving the finger scrolls as usual; afterwards scrolling is blocked,
 * the entry follows the finger, the list auto-scrolls near the edges, and release drops it on an hour.
 * Touch and pointer events are both handled because browsers may cancel pointer streams on touch.
 */
export function useEntryDrag(onDrop: (id: string, hour: number) => void) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const pending = useRef<{ x: number; y: number; timer: number } | null>(null)
  const suppressClick = useRef(false)
  const onDropRef = useRef(onDrop)
  onDropRef.current = onDrop

  const update = (patch: Partial<DragState> | null) => {
    dragRef.current = patch === null ? null : { ...dragRef.current!, ...patch }
    setDrag(dragRef.current)
  }

  // Block page scrolling while an entry is being dragged. Registered once and non-passive, so the
  // browser waits for it from the first touch on (a listener added mid-gesture would be too late).
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault()
    }
    window.addEventListener('touchmove', block, { passive: false })
    return () => window.removeEventListener('touchmove', block)
  }, [])

  // Cancel a pending long press when the finger moves (= the user scrolls) or lifts.
  useEffect(() => {
    const cancel = () => {
      if (pending.current) window.clearTimeout(pending.current.timer)
      pending.current = null
    }
    const move = (x: number, y: number) => {
      const p = pending.current
      if (p && Math.hypot(x - p.x, y - p.y) > MOVE_TOLERANCE) cancel()
    }
    const onPointerMove = (e: PointerEvent) => move(e.clientX, e.clientY)
    const onTouchMove = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('pointerup', cancel)
    window.addEventListener('touchend', cancel)
    window.addEventListener('touchcancel', cancel)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('scroll', cancel, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('pointerup', cancel)
      window.removeEventListener('touchend', cancel)
      window.removeEventListener('touchcancel', cancel)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('scroll', cancel)
    }
  }, [])

  // Active drag: follow the pointer, auto-scroll near the edges, drop on release.
  const active = drag != null
  // biome-ignore lint/correctness/useExhaustiveDependencies: only (re)subscribe when a drag starts or ends; everything else is read from refs
  useEffect(() => {
    if (!active) return
    const move = (x: number, y: number) => update({ x, y, hour: hourAt(x, y) })
    const end = () => {
      const d = dragRef.current
      if (d && d.hour != null && d.hour !== d.fromHour) onDropRef.current(d.id, d.hour)
      suppressClick.current = true // the click that follows a drag must not open the entry
      update(null)
    }
    // The system took the touch away (app switch, notification, gesture): drop nothing, but end the drag — a drag
    // left running blocks every later scroll of the page.
    const abort = () => {
      suppressClick.current = true
      update(null)
    }
    const onPointerMove = (e: PointerEvent) => move(e.clientX, e.clientY)
    const onTouchMove = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY)
    let raf = 0
    const tick = () => {
      const d = dragRef.current
      if (d) {
        const dy = d.y < EDGE ? -10 : d.y > window.innerHeight - EDGE - 60 ? 10 : 0
        if (dy) {
          window.scrollBy(0, dy)
          update({ hour: hourAt(d.x, d.y) })
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('pointerup', end)
    window.addEventListener('touchend', end)
    window.addEventListener('touchcancel', abort)
    window.addEventListener('blur', abort)
    document.body.style.userSelect = 'none'
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('touchend', end)
      window.removeEventListener('touchcancel', abort)
      window.removeEventListener('blur', abort)
      document.body.style.userSelect = ''
    }
  }, [active])

  /** Spread on an entry card to make it draggable. */
  const handlers = (entry: { id: string; label: string; hour: number }) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return
      const x = e.clientX,
        y = e.clientY
      const timer = window.setTimeout(() => {
        pending.current = null
        navigator.vibrate?.(30)
        dragRef.current = { id: entry.id, label: entry.label, fromHour: entry.hour, x, y, hour: entry.hour }
        setDrag(dragRef.current)
      }, LONG_PRESS_MS)
      pending.current = { x, y, timer }
    },
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(), // no long-press menu on Android
  })

  /** True once after a drag ended — use to ignore the click that the release produces. */
  const consumeClick = () => {
    const v = suppressClick.current
    suppressClick.current = false
    return v
  }

  return { drag, handlers, consumeClick }
}
