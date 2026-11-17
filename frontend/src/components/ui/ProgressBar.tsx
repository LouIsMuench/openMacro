/** Target mark styles: `line` thin full-height line (text at 55 %), `pin` a little taller than the bar (text),
 * `goal` like `pin`, centred on its position, text at 75 % with a surface outline. */
export type MarkerStyle = 'line' | 'pin' | 'goal'

const MARKER: Record<MarkerStyle, string> = {
  line: 'absolute top-0 h-full w-0.5 bg-text/55',
  pin: 'absolute -inset-y-0.5 w-0.5 rounded-full bg-text',
  goal: 'absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-text/75 outline-1 outline-surface',
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/**
 * Fill and target mark (as shares of the track) for a bar against a target whose scale grows with the amount:
 * the track spans `overshoot` × the larger of amount and target, so going over stays visible next to the mark.
 * Without a target there is no mark (the scale is then the amount alone).
 */
export function targetShares(amount: number, target: number | null | undefined, overshoot: number): { fraction: number; marker?: number } {
  const scale = Math.max(amount, target ?? 0, 1e-9) * overshoot
  return target == null ? { fraction: amount / scale } : { fraction: amount / scale, marker: target / scale }
}

/**
 * Horizontal progress bar: a track and a fill in a data colour, optionally a target mark. Going over a target is
 * shown neutrally (no red): the fill keeps its colour. Fill and mark are shares of the track, clamped to 0…1.
 * - `fill="scale"` (default) grows the fill with `scaleX` and animates it unless `animate={false}`;
 *   `fill="width"` sets its width (round end caps, no animation).
 * - `className` sets size and spacing (default `h-2`); `track` picks the track colour.
 * Spans throughout, so it may sit inside a button. Decorative: the numbers stand next to it.
 */
export function ProgressBar({
  fraction,
  color,
  marker,
  markerStyle = 'line',
  track = 'track',
  fill = 'scale',
  animate = true,
  className = 'h-2',
}: {
  fraction: number
  /** CSS colour, a token (e.g. `var(--color-protein)`). */
  color: string
  marker?: number
  markerStyle?: MarkerStyle
  track?: 'track' | 'surface-3'
  fill?: 'scale' | 'width'
  animate?: boolean
  className?: string
}) {
  const f = clamp01(fraction)
  return (
    <span aria-hidden className={`relative block ${className}`}>
      <span className={`absolute inset-0 block overflow-hidden rounded-full ${track === 'track' ? 'bg-track' : 'bg-surface-3'}`}>
        {fill === 'scale' ? (
          <span
            className={`block h-full w-full origin-left rounded-full${animate ? ' transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)]' : ''}`}
            style={{ transform: `scaleX(${f})`, background: color }}
          />
        ) : (
          <span className="block h-full rounded-full" style={{ width: `${f * 100}%`, background: color }} />
        )}
      </span>
      {marker != null && <span className={MARKER[markerStyle]} style={{ left: `${clamp01(marker) * 100}%` }} />}
    </span>
  )
}
