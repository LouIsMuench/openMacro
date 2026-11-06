import { type KeyboardEvent, useEffect, useLayoutEffect, useRef } from 'react'
import { haptic } from './motion'

const PX_PER_KG = 20
const MIN = 30
const MAX = 250
const round1 = (v: number) => Math.round(v * 10) / 10
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v))
const LABELS = Array.from({ length: (MAX - MIN) / 5 + 1 }, (_, i) => MIN + i * 5)

/**
 * Horizontal ruler for a target weight (0.1 kg steps). It is a native scroller, so a flick glides with the
 * system's momentum; the value sits under the fixed centre line. The stretch between the current weight and the
 * target is tinted. A light tick on every whole kilogram. Arrow keys: ±0.1 kg (with Shift ±1 kg).
 */
export function WeightRuler({ value, current, onChange, label }: { value: number; current: number | null; onChange(v: number): void; label: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  /** The value this scroller last reported (scroll-driven changes must not scroll it again). */
  const reported = useRef<number | null>(null)
  const lastKg = useRef(Math.floor(value))
  /** Target of a scroll the ruler started itself (typed value): its intermediate positions are not user input. */
  const gliding = useRef<number | null>(null)

  const leftFor = (v: number) => (clamp(v) - MIN) * PX_PER_KG

  // External changes (typed value, type switch) move the ruler; its own scrolling does not.
  // biome-ignore lint/correctness/useExhaustiveDependencies: leftFor only depends on constants
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || reported.current === value) return
    const first = reported.current == null
    reported.current = value
    gliding.current = first ? null : leftFor(value)
    el.scrollTo({ left: leftFor(value), behavior: first ? 'instant' : 'smooth' })
  }, [value])

  useEffect(() => {
    lastKg.current = Math.floor(value)
  }, [value])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    if (gliding.current != null) {
      if (Math.abs(el.scrollLeft - gliding.current) > 1) return
      gliding.current = null
      return
    }
    const v = round1(clamp(MIN + el.scrollLeft / PX_PER_KG))
    if (v === reported.current) return
    reported.current = v
    const kg = Math.floor(v)
    if (kg !== lastKg.current) {
      lastKg.current = kg
      haptic(4)
    }
    onChange(v)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.1
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0
    if (!d) return
    e.preventDefault()
    onChange(round1(clamp(value + d)))
  }

  const lo = current == null ? null : Math.min(current, value)
  const hi = current == null ? null : Math.max(current, value)

  return (
    <div className="relative">
      <div
        ref={scroller}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={value}
        aria-valuetext={`${value} kg`}
        onScroll={onScroll}
        onPointerDown={() => {
          gliding.current = null
        }}
        onKeyDown={onKeyDown}
        className="no-scrollbar flex overflow-x-auto overscroll-x-contain outline-none focus-visible:ring-2 focus-visible:ring-carbs"
        style={{ maskImage: 'linear-gradient(to right, transparent, #000 15%, #000 85%, transparent)' }}
      >
        <div className="shrink-0 basis-1/2" />
        <div className="relative h-[84px] shrink-0" style={{ width: (MAX - MIN) * PX_PER_KG }}>
          {lo != null && hi != null && hi > lo && (
            <div className="absolute bottom-0 h-[44px] bg-carbs/25" style={{ left: leftFor(lo), width: (clamp(hi) - clamp(lo)) * PX_PER_KG }} aria-hidden />
          )}
          <div
            className="absolute inset-x-0 bottom-0 h-[44px]"
            aria-hidden
            style={{
              background: [
                `repeating-linear-gradient(to right, var(--color-text) 0 1.5px, transparent 1.5px ${PX_PER_KG * 5}px) left bottom / 100% 100% no-repeat`,
                `repeating-linear-gradient(to right, var(--color-muted) 0 1px, transparent 1px ${PX_PER_KG / 2}px) left bottom / 100% 60% no-repeat`,
              ].join(','),
            }}
          />
          {LABELS.map((k) => (
            <span key={k} className="absolute top-1 -translate-x-1/2 text-xs tabular-nums text-muted" style={{ left: leftFor(k) }} aria-hidden>
              {k}
            </span>
          ))}
        </div>
        <div className="shrink-0 basis-1/2" />
      </div>
      <div className="pointer-events-none absolute bottom-0 left-1/2 h-[64px] w-[3px] -translate-x-1/2 rounded-full bg-carbs" aria-hidden />
    </div>
  )
}
