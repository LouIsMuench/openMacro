import { useCallback, useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { lockAxis } from '../lib/gestures'
import { project, rubberband, SPRINGS, VelocityTracker } from '../lib/physics'
import { IconClose } from './icons'
import { haptic, SpringValue } from './motion'

/** Current panel height (the distance it travels to leave the screen). */
const heightOf = (el: HTMLElement | null) => el?.offsetHeight || window.innerHeight * 0.88

/**
 * Bottom sheet with physical motion: it rises from the bottom on a critically damped spring and leaves
 * the same way. The grabber + header follow the finger 1:1 (rubber-banding upwards); on release the
 * flick is projected and the sheet either settles back or is thrown out with the finger's velocity.
 * Grabbing it mid-animation catches it where it is. `full` keeps a fixed height so lists don't jump;
 * `auto` hugs content.
 */
export function Sheet({ open, onClose, title, children, footer, size = 'full', right }: {
  open: boolean
  onClose(): void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'full' | 'auto'
  right?: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const spring = useRef<SpringValue | null>(null)
  const drag = useRef<{ id: number; y0: number; x0: number; dragging: boolean; startX: number } | null>(null)
  const tracker = useRef(new VelocityTracker())
  const closing = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const render = useCallback((y: number) => {
    const p = panel.current, s = scrim.current
    if (!p || !s) return
    // No transform at rest: a transformed ancestor would trap position:fixed children.
    p.style.transform = Math.abs(y) < 0.5 ? '' : `translate3d(0, ${y}px, 0)`
    s.style.opacity = String(Math.min(1, Math.max(0, 1 - y / heightOf(panel.current))))
  }, [])

  // Enter: from just below the screen to rest.
  useLayoutEffect(() => {
    if (!open) return
    closing.current = false
    const s = new SpringValue(heightOf(panel.current), render)
    spring.current = s
    render(heightOf(panel.current))
    s.to(0, { params: SPRINGS.sheet })
    return () => s.stop()
  }, [open, render])

  /** Leave along the same path it came from, then tell the owner. */
  const dismiss = useCallback((velocity = 0) => {
    if (closing.current) return
    closing.current = true
    spring.current?.to(heightOf(panel.current), { velocity: Math.max(velocity, 0), params: SPRINGS.sheet, onRest: () => onCloseRef.current() })
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismiss()
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, dismiss])

  const grab = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (closing.current || (e.pointerType === 'mouse' && e.button !== 0)) return
      const s = spring.current
      s?.stop() // catch it where it is (presentation value)
      drag.current = { id: e.pointerId, y0: e.clientY, x0: s?.x ?? 0, dragging: false, startX: e.clientX }
      tracker.current.reset()
      tracker.current.add(s?.x ?? 0, e.timeStamp)
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current
      if (!d || e.pointerId !== d.id) return
      const dy = e.clientY - d.y0
      if (!d.dragging) {
        // Small taps on header controls stay taps; only a clearly vertical move starts dragging.
        if (lockAxis(e.clientX - d.startX, dy) !== 'y') return
        d.dragging = true
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const raw = d.x0 + dy
      const y = raw < 0 ? rubberband(raw, heightOf(panel.current)) : raw
      spring.current?.set(y)
      tracker.current.add(y, e.timeStamp)
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current
      drag.current = null
      if (!d || e.pointerId !== d.id || !d.dragging) {
        if (d && spring.current && Math.abs(spring.current.x) > 0.5) spring.current.to(0, { params: SPRINGS.sheet })
        return
      }
      const s = spring.current
      if (!s) return
      const v = tracker.current.velocity()
      // Decide by where the flick is going, not where the finger let go.
      const projected = s.x + project(v)
      if (projected > heightOf(panel.current) * 0.5 && v > -100) {
        haptic()
        dismiss(v)
      } else {
        s.to(0, { velocity: v, params: Math.abs(v) > 600 ? SPRINGS.flick : SPRINGS.sheet })
      }
    },
    onPointerCancel: () => {
      drag.current = null
      spring.current?.to(0, { params: SPRINGS.sheet })
    },
  }

  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: backdrop tap; keyboard users have Escape and the close button */}
      <div ref={scrim} className="absolute inset-0 bg-black/55" style={{ opacity: 0 }} onClick={() => dismiss()} />
      <div
        ref={panel}
        className={`pb-safe sheet-material relative flex w-full max-w-xl flex-col rounded-t-[28px] will-change-transform sm:rounded-[28px] ${
          size === 'full' ? 'h-[88dvh] sm:h-[80dvh]' : 'max-h-[88dvh]'
        }`}
        style={{ transform: 'translate3d(0, 100vh, 0)' }}
      >
        <div className="touch-none select-none" {...grab}>
          <div className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-white/25" aria-hidden />
          <div className="flex items-center gap-2 px-3 py-2.5">
            <button onClick={() => dismiss()} className="pressable grid h-9 w-9 place-items-center rounded-full bg-white/8 text-text" aria-label="Close">
              <IconClose width={20} height={20} />
            </button>
            <div className="min-w-0 flex-1 text-center text-[17px] font-semibold tracking-[-0.01em]">{title}</div>
            <div className="min-w-[36px]">{right}</div>
          </div>
        </div>
        <div className="scroll-edge min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="border-t border-white/6">{footer}</div>}
      </div>
    </div>
  )
}
