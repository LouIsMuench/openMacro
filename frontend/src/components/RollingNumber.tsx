import { useEffect, useRef } from 'react'
import { SpringValue } from './motion'

/** Critically damped, unhurried: the number settles without overshooting. */
const ROLL = { damping: 1, response: 0.45 }

/**
 * A number that glides to its new value (calories eaten, remaining …) instead of jumping, so a change reads as a
 * change. It starts at its first value (no count-up on mount), continues from wherever it is when the value changes
 * again, and jumps straight to the value with "reduce motion". Writes the text directly — no re-render per frame.
 */
export function RollingNumber({ value, format }: { value: number | null | undefined; format(n: number): string }) {
  const el = useRef<HTMLSpanElement>(null)
  const fmt = useRef(format)
  fmt.current = format
  const spring = useRef<SpringValue | null>(null)
  spring.current ??= new SpringValue(value ?? 0, (x) => {
    if (el.current) el.current.textContent = fmt.current(x)
  })
  useEffect(() => {
    if (value != null) spring.current!.to(value, { params: ROLL })
  }, [value])
  useEffect(() => () => spring.current?.stop(), [])
  return <span ref={el}>{value == null ? '–' : format(spring.current.x)}</span>
}
