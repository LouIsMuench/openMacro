import { createPortal } from 'react-dom'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { lockAxis } from '../lib/gestures'
import { project, rubberband, SPRINGS, VelocityTracker } from '../lib/physics'
import { t } from '../i18n'
import { IconBack, IconClose } from './icons'
import { haptic, prefersReducedMotion, SpringValue } from './motion'
import { useFocusTrap } from './useFocusTrap'

/** Current panel height (the distance it travels to leave the screen). */
const heightOf = (el: HTMLElement | null) => el?.offsetHeight || window.innerHeight * 0.88

/**
 * Bottom sheet with physical motion: it rises from the bottom on a critically damped spring and leaves
 * the same way. The grabber + header follow the finger 1:1 (rubber-banding upwards); on release the
 * flick is projected and the sheet either settles back or is thrown out with the finger's velocity.
 * Grabbing it mid-animation catches it where it is. `full` keeps a fixed height so lists don't jump;
 * `auto` hugs content. Closed from outside (back button, a store change) it still slides out, and once its
 * content is scrolled to the top a downward drag on the content moves the sheet too.
 * Keyboard and screen readers: focus moves into the panel on open, Tab stays inside, and focus returns to the
 * control that opened it. With "reduce motion" it appears and leaves without travelling.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'full',
  right,
  back,
  beforeClose,
}: {
  open: boolean
  onClose(): void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'full' | 'auto'
  right?: ReactNode
  /** Sub-page of the sheet: the one button top left is "‹" (one step back) instead of "✕". */
  back?: { label: string; onClick(): void }
  /** Asked before closing by the user (✕, swipe down, backdrop, Escape): `false` keeps it open (e.g. unsaved changes). */
  beforeClose?: () => boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const content = useRef<HTMLDivElement>(null)
  // Stays mounted after `open` turns false until the exit animation has finished.
  const [mounted, setMounted] = useState(open)
  const scrim = useRef<HTMLDivElement>(null)
  const spring = useRef<SpringValue | null>(null)
  const drag = useRef<{ id: number; y0: number; x0: number; dragging: boolean; startX: number } | null>(null)
  const tracker = useRef(new VelocityTracker())
  const closing = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const beforeCloseRef = useRef(beforeClose)
  beforeCloseRef.current = beforeClose
  useFocusTrap(panel, open)

  const render = useCallback((y: number) => {
    const p = panel.current,
      s = scrim.current
    if (!p || !s) return
    // No transform at rest: a transformed ancestor would trap position:fixed children.
    p.style.transform = Math.abs(y) < 0.5 ? '' : `translate3d(0, ${y}px, 0)`
    s.style.opacity = String(Math.min(1, Math.max(0, 1 - y / heightOf(panel.current))))
  }, [])

  // Enter: from just below the screen to rest.
  useLayoutEffect(() => {
    if (!open) return
    setMounted(true)
    closing.current = false
    const s = new SpringValue(heightOf(panel.current), render)
    spring.current = s
    if (prefersReducedMotion()) {
      s.set(0)
      return () => s.stop()
    }
    render(heightOf(panel.current))
    s.to(0, { params: SPRINGS.sheet })
    return () => s.stop()
  }, [open, render])

  // Closed from outside: slide out along the same path, then unmount. (After our own dismiss it is already gone.)
  useEffect(() => {
    if (open || !mounted) return
    const s = spring.current
    if (closing.current || !s || !panel.current || prefersReducedMotion()) {
      setMounted(false)
      return
    }
    closing.current = true
    s.to(heightOf(panel.current), { params: SPRINGS.sheet, onRest: () => setMounted(false) })
  }, [open, mounted])

  /** Leave along the same path it came from, then tell the owner. */
  const dismiss = useCallback((velocity = 0) => {
    if (closing.current) return
    if (beforeCloseRef.current?.() === false) {
      spring.current?.to(0, { params: SPRINGS.sheet })
      return
    }
    closing.current = true
    if (prefersReducedMotion()) {
      onCloseRef.current()
      return
    }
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

  /** Finger released after dragging: projected flick decides between throwing it out and settling back. */
  const release = useCallback(() => {
    const s = spring.current
    if (!s) return
    const v = tracker.current.velocity()
    const projected = s.x + project(v)
    if (projected > heightOf(panel.current) * 0.5 && v > -100) {
      haptic()
      dismiss(v)
    } else {
      s.to(0, { velocity: v, params: Math.abs(v) > 600 ? SPRINGS.flick : SPRINGS.sheet })
    }
  }, [dismiss])

  // Pull down from the content when it is scrolled to the top (touch; the content keeps scrolling otherwise).
  useEffect(() => {
    const el = content.current
    if (!open || !el) return
    let start: { x: number; y: number; atTop: boolean } | null = null
    let y0 = 0
    let active = false
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || closing.current) {
        start = null
        return
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, atTop: el.scrollTop <= 0 }
      active = false
    }
    const onMove = (e: TouchEvent) => {
      if (!start) return
      const t = e.touches[0]
      if (!active) {
        const dx = t.clientX - start.x,
          dy = t.clientY - start.y
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        if (!start.atTop || el.scrollTop > 0 || lockAxis(dx, dy) !== 'y' || dy < 0) {
          start = null
          return
        }
        active = true
        spring.current?.stop()
        tracker.current.reset()
        y0 = t.clientY - (spring.current?.x ?? 0)
      }
      e.preventDefault() // the sheet moves instead of the content
      const y = Math.max(0, t.clientY - y0)
      spring.current?.set(y)
      tracker.current.add(y, e.timeStamp)
    }
    const onEnd = () => {
      if (active) release()
      start = null
      active = false
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [open, release])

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
      // Decide by where the flick is going, not where the finger let go.
      release()
    },
    onPointerCancel: () => {
      drag.current = null
      spring.current?.to(0, { params: SPRINGS.sheet })
    },
  }

  if (!open && !mounted) return null
  // Rendered into <body>: a sheet opened from inside another sheet (a menu, the unit list) would otherwise be
  // positioned and clipped by the outer panel, whose will-change: transform makes it the containing block.
  return createPortal(
    // While sliding out after an outside close it is inert: no clicks, not in the accessibility tree.
    <div
      className="fixed inset-0 z-40 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      inert={!open || undefined}
      aria-hidden={!open || undefined}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: backdrop tap; keyboard users have Escape and the close button */}
      <div ref={scrim} className="absolute inset-0 bg-scrim" style={{ opacity: 0 }} onClick={() => open && dismiss()} />
      <div
        ref={panel}
        tabIndex={-1}
        data-testid="sheet-panel"
        className={`pb-safe sheet-material relative flex outline-none w-full max-w-xl flex-col rounded-t-card will-change-transform sm:rounded-card ${
          size === 'full' ? 'h-[88dvh] sm:h-[80dvh]' : 'max-h-[88dvh]'
        }`}
        style={{ transform: 'translate3d(0, 100vh, 0)' }}
      >
        <div className="touch-none select-none" {...grab}>
          <div className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-text/25" aria-hidden />
          <div className="flex items-center gap-2 px-3 py-2.5">
            {/* A 44 px target around the 36 px circle; the negative margin keeps the header's size and the title's centre. */}
            <button
              onClick={() => (back ? back.onClick() : dismiss())}
              className="pressable -m-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-text"
              aria-label={back ? back.label : t('Close')}
            >
              <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-text/8">
                {back ? <IconBack width={20} height={20} /> : <IconClose width={20} height={20} />}
              </span>
            </button>
            <div id={titleId} className="min-w-0 flex-1 text-center text-section font-semibold tracking-[-0.01em]">
              {title}
            </div>
            <div className="min-w-[36px]">{right}</div>
          </div>
        </div>
        <div ref={content} className="scroll-edge min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </div>
        {footer && <div className="border-t border-line">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
