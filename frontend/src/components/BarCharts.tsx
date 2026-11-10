import { useState, type PointerEvent } from 'react'
import { t } from '../i18n'
import { niceTicks, type Granularity } from '../lib/analytics'
import { fmt1, formatDate } from '../lib/format'
import type { Waterfall } from '../lib/metrics'
import type { ISODate } from '../lib/types'
import { useAppear, useWidth } from './charts'

const PAD = { top: 12, right: 12, bottom: 28, left: 0 }

/** Bars grow from the baseline when the chart first appears. */
const grow = (shown: boolean) => ({
  transform: shown ? 'scaleY(1)' : 'scaleY(0)',
  transformBox: 'fill-box' as const,
  transformOrigin: 'bottom',
  transition: 'transform var(--motion-base) var(--ease-spring)',
})

export interface BarStack {
  values: (number | null)[]
  color: string
}

/**
 * Bar chart for the metric screens: stacked series (bottom first), an optional target drawn as a solid step line and an
 * optional reference range as a shaded band. Tap / drag selects a bar (`onHover`), the others dim.
 */
export function BarChart({
  dates,
  stacks,
  target,
  band,
  format,
  height = 300,
  onHover,
  axis = 'fit',
  granularity = 'D',
  targetColor = 'var(--color-text)',
}: {
  dates: ISODate[]
  stacks: BarStack[]
  target?: (number | null)[]
  band?: ({ lo: number; hi: number } | null)[]
  format(v: number): string
  height?: number
  onHover?(i: number | null): void
  axis?: 'fit' | 'expanded'
  granularity?: Granularity
  targetColor?: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>(360)
  const [hover, setHover] = useState<number | null>(null)
  const shown = useAppear()
  const n = dates.length
  const innerW = width - PAD.left - PAD.right
  const innerH = height - PAD.top - PAD.bottom
  const sums = dates.map((_, i) => stacks.reduce((a, s) => a + (s.values[i] ?? 0), 0))
  const peak = Math.max(0, ...sums, ...(target ?? []).map((v) => v ?? 0), ...(band ?? []).map((b) => (b && Number.isFinite(b.hi) ? b.hi : (b?.lo ?? 0))))
  if (!n || peak <= 0)
    return (
      <div ref={ref} className="grid place-items-center text-sm text-muted" style={{ height }}>
        {t('No data yet')}
      </div>
    )
  const ticks = niceTicks(0, peak * (axis === 'expanded' ? 1.5 : 1.08), 3)
  const top = Math.max(ticks.at(-1)!, peak * 1.04)
  const slot = innerW / n
  const barW = Math.max(1.5, Math.min(36, slot * 0.72))
  const x = (i: number) => PAD.left + slot * i + slot / 2
  const y = (v: number) => PAD.top + (1 - v / top) * innerH
  const xTicks = n > 1 ? Array.from({ length: Math.min(6, n) }, (_, k) => Math.round((k / Math.max(1, Math.min(6, n) - 1)) * (n - 1))) : [0]

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - PAD.left) / slot)))
    setHover(i)
    onHover?.(i)
  }
  const leave = () => {
    setHover(null)
    onHover?.(null)
  }
  const targetPath = target
    ?.map((v, i) =>
      v == null ? '' : `${i === 0 || target[i - 1] == null ? 'M' : 'L'}${(x(i) - slot / 2).toFixed(1)},${y(v).toFixed(1)}H${(x(i) + slot / 2).toFixed(1)}`,
    )
    .join('')

  return (
    <div ref={ref} className="select-none">
      <svg width={width} height={height} className="touch-pan-y" onPointerDown={onPointer} onPointerMove={onPointer} onPointerLeave={leave} role="img">
        {band?.map(
          (b, i) =>
            b && (
              <rect
                key={`b${i}`}
                x={x(i) - slot / 2}
                width={slot + 0.5}
                y={y(Math.min(b.hi, top))}
                height={Math.max(0, y(b.lo) - y(Math.min(b.hi, top)))}
                fill={stacks[0]?.color}
                opacity={0.18}
              />
            ),
        )}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={width} y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth={1} />
            <text x={4} y={y(v) - 4} className="fill-muted text-micro tabular-nums">
              {format(v)}
            </text>
          </g>
        ))}
        {dates.map((_, i) => {
          let acc = 0
          return (
            <g key={i} opacity={hover == null || hover === i ? 1 : 0.45} style={grow(shown)}>
              {stacks.map((s, k) => {
                const v = s.values[i] ?? 0
                if (v <= 0) return null
                const y0 = y(acc),
                  y1 = y(acc + v)
                acc += v
                const isTop = stacks.slice(k + 1).every((o) => (o.values[i] ?? 0) <= 0)
                return (
                  <rect key={k} x={x(i) - barW / 2} y={y1} width={barW} height={Math.max(0.5, y0 - y1)} fill={s.color} rx={isTop ? Math.min(4, barW / 2) : 0} />
                )
              })}
            </g>
          )
        })}
        {targetPath && <path d={targetPath} fill="none" stroke={targetColor} strokeOpacity={0.6} strokeWidth={1.5} data-testid="bar-target" />}
        <line x1={0} x2={width} y1={height - PAD.bottom} y2={height - PAD.bottom} className="stroke-line" strokeWidth={1} />
        {xTicks.map((i, k) => (
          <text key={k} x={x(i)} y={height - 8} textAnchor={k === 0 ? 'start' : k === xTicks.length - 1 ? 'end' : 'middle'} className="fill-muted text-micro">
            {formatDate(dates[i], granularity === 'M' ? 'monthShort' : 'short')}
          </text>
        ))}
      </svg>
    </div>
  )
}

/**
 * Goal progress as a waterfall: the distance at the start, a floating bar per week (towards = toned down, away = full)
 * and the distance now in grey. Tapping a week shows "Week 5: 1.9 kg loss" above it.
 */
export function WaterfallChart({
  wf,
  color,
  direction,
  height = 320,
}: {
  wf: Waterfall
  color: string
  /** Whether the goal is to lose (distance shrinking = loss) or to gain. */
  direction: 'lose' | 'gain'
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>(360)
  const [sel, setSel] = useState<number | null>(null)
  const shown = useAppear()
  const bars = [
    { from: 0, to: wf.start, kind: 'start' as const, label: t('Week 0') },
    ...wf.steps.map((s) => ({ from: s.from, to: s.to, kind: s.kind, label: t('Week {n}', { n: s.week }) })),
    { from: 0, to: wf.current, kind: 'now' as const, label: t('This Week') },
  ]
  const n = bars.length
  const innerW = width - PAD.left - PAD.right
  const innerH = height - PAD.top - PAD.bottom
  const peak = Math.max(...bars.map((b) => Math.max(b.from, b.to)), 0.5)
  const ticks = niceTicks(0, peak * 1.08, 3)
  const top = Math.max(ticks.at(-1)!, peak * 1.04)
  const slot = innerW / n
  const barW = Math.max(3, Math.min(30, slot * 0.8))
  const x = (i: number) => PAD.left + slot * i + slot / 2
  const y = (v: number) => PAD.top + (1 - v / top) * innerH
  const fill = (k: (typeof bars)[number]['kind']) =>
    k === 'now' ? 'var(--color-surface-3)' : k === 'towards' ? `color-mix(in srgb, ${color} 45%, var(--color-bg))` : color
  const labelIdx = [0, Math.round((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i)
  const s = sel != null ? bars[sel] : null
  const change = s && (s.kind === 'towards' || s.kind === 'away') ? Math.abs(s.to - s.from) : null
  const loss = s ? (s.kind === 'towards') === (direction === 'lose') : false

  return (
    <div ref={ref} className="relative select-none">
      <svg
        width={width}
        height={height}
        className="touch-pan-y"
        role="img"
        aria-label={t('Goal progress by week')}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setSel(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - PAD.left) / slot))))
        }}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={width} y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth={1} />
            <text x={4} y={y(v) - 4} className="fill-muted text-micro tabular-nums">
              {v}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const lo = Math.min(b.from, b.to),
            hi = Math.max(b.from, b.to)
          return (
            <g key={i} opacity={sel == null || sel === i ? 1 : 0.55}>
              <rect
                x={x(i) - barW / 2}
                y={y(hi)}
                width={barW}
                height={Math.max(1, y(lo) - y(hi))}
                rx={Math.min(4, barW / 2, Math.max(1, y(lo) - y(hi)) / 2)}
                fill={fill(b.kind)}
                style={grow(shown)}
              />
              {i < n - 1 && <line x1={x(i) + barW / 2} x2={x(i + 1) - barW / 2} y1={y(b.to)} y2={y(b.to)} stroke="var(--color-muted)" strokeOpacity={0.5} />}
            </g>
          )
        })}
        <line x1={0} x2={width} y1={height - PAD.bottom} y2={height - PAD.bottom} className="stroke-line" strokeWidth={1} />
        {labelIdx.map((i, k) => (
          <text key={i} x={x(i)} y={height - 8} textAnchor={k === 0 ? 'start' : k === labelIdx.length - 1 ? 'end' : 'middle'} className="fill-muted text-micro">
            {bars[i].label}
          </text>
        ))}
      </svg>
      {s && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-text px-2.5 py-1.5 text-sm text-bg"
          style={{ left: Math.min(width - 90, Math.max(90, x(sel!))), top: y(Math.max(s.from, s.to)) - 8 }}
          data-testid="waterfall-tip"
        >
          {s.label}: {change != null ? t(loss ? '{kg} {wu} loss' : '{kg} {wu} gain', { kg: fmt1(change) }) : t('{kg} {wu} to go', { kg: fmt1(s.to) })}
        </div>
      )}
    </div>
  )
}
