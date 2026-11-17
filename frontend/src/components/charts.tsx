import { type PointerEvent, type Ref, useEffect, useId, useMemo, useRef, useState } from 'react'
import { axisDomain, extent, linePath, niceTicks, type Granularity } from '../lib/analytics'
import { formatDate } from '../lib/format'
import type { Band } from '../lib/insights'
import type { ISODate } from '../lib/types'
import { t } from '../i18n'

export function useWidth<T extends HTMLElement>(fallback = 320) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(fallback)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, Math.round(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

const NOT_SHOWN = Symbol('not shown')

/**
 * False on the first frame, true afterwards: lets bars grow and lines fade in with a CSS transition when a chart
 * first appears (prefers-reduced-motion shortens every transition to 1 ms globally). A changed `key` starts over
 * (false again until the next frame). `frames: 2` waits one more frame so the 0 state is painted first.
 */
export function useAppear(key: unknown = null, frames: 1 | 2 = 1) {
  const [shownKey, setShownKey] = useState<unknown>(NOT_SHOWN)
  useEffect(() => {
    const show = () => setShownKey(key)
    const id = requestAnimationFrame(frames === 2 ? () => requestAnimationFrame(show) : show)
    const timer = setTimeout(show, 120) // where frames don't run (hidden webview)
    return () => {
      cancelAnimationFrame(id)
      clearTimeout(timer)
    }
  }, [key, frames])
  return shownKey === key
}

/** Fade-in style for chart lines and areas. */
export const fadeIn = (shown: boolean) => ({ opacity: shown ? 1 : 0, transition: 'opacity var(--motion-base) var(--ease-spring)' })

/** Bars grow from the baseline when the chart first appears. */
export const grow = (shown: boolean) => ({
  transform: shown ? 'scaleY(1)' : 'scaleY(0)',
  transformBox: 'fill-box' as const,
  transformOrigin: 'bottom',
  transition: 'transform var(--motion-base) var(--ease-spring)',
})

/** Padding of the large charts: labels inside on the left, dates below. */
export const CHART_PAD = { top: 12, right: 12, bottom: 28, left: 0 }

/** "No data yet" in place of a large chart, at its height (the ref keeps measuring the width). */
export function ChartEmpty({ ref, height }: { ref: Ref<HTMLDivElement>; height: number }) {
  return (
    <div ref={ref} className="grid place-items-center text-label text-muted" style={{ height }}>
      {t('No data yet')}
    </div>
  )
}

/** Solid horizontal grid lines with their value inside on the left. */
export function GridLines({ ticks, y, width, format }: { ticks: number[]; y(v: number): number; width: number; format(v: number): string | number }) {
  return ticks.map((v) => (
    <g key={v}>
      <line x1={0} x2={width} y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth={1} />
      <text x={4} y={y(v) - 4} className="fill-muted text-micro tabular-nums">
        {format(v)}
      </text>
    </g>
  ))
}

/** Baseline and the labels below it (first left-aligned, last right-aligned, the others centred). */
export function XAxis({ width, height, labels }: { width: number; height: number; labels: { key: number; x: number; text: string }[] }) {
  return (
    <>
      <line x1={0} x2={width} y1={height - CHART_PAD.bottom} y2={height - CHART_PAD.bottom} className="stroke-line" strokeWidth={1} />
      {labels.map((l, k) => (
        <text key={l.key} x={l.x} y={height - 8} textAnchor={k === 0 ? 'start' : k === labels.length - 1 ? 'end' : 'middle'} className="fill-muted text-micro">
          {l.text}
        </text>
      ))}
    </>
  )
}

/** Date labels at the indices `idx` for `XAxis`. */
export const dateLabels = (dates: ISODate[], idx: number[], x: (i: number) => number, granularity: Granularity) =>
  idx.map((i, k) => ({ key: k, x: x(i), text: formatDate(dates[i], granularity === 'M' ? 'monthShort' : 'short') }))

/** Vertical gradient under a line: 22 % of the line colour at the top, nothing at the bottom. */
export function AreaGradient({ id, color }: { id: string; color: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity={0.22} />
        <stop offset="1" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  )
}

/** A unique id that is safe inside `url(#…)`. */
export const useGradientId = () => `g${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

/** Index of the last value that is not null, or -1. */
function lastIndex(values: (number | null)[]) {
  for (let i = values.length - 1; i >= 0; i--) if (values[i] != null) return i
  return -1
}

/** Filled end point with a ring in the card colour. */
function EndDot({ cx, cy, color, r = 3.5 }: { cx: number; cy: number; color: string; r?: number }) {
  return <circle cx={cx} cy={cy} r={r} fill={color} stroke="var(--color-surface)" strokeWidth={2} />
}

/** Tiny line chart for dashboard cards: line, soft area below, and a dot on the latest value. */
export function Sparkline({ values, color, height = 44, fill = true }: { values: (number | null)[]; color: string; height?: number; fill?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>(140)
  const gradient = useGradientId()
  const shown = useAppear()
  const dom = extent([values], 0.15, 0.5)
  if (!dom) return <div ref={ref} style={{ height }} />
  const n = values.length
  const x = (i: number) => 4 + (n <= 1 ? (w - 8) / 2 : (i / (n - 1)) * (w - 8))
  const y = (v: number) => 5 + (1 - (v - dom[0]) / (dom[1] - dom[0])) * (height - 10)
  const d = linePath(values, x, y)
  const last = lastIndex(values)
  return (
    <div ref={ref}>
      <svg width={w} height={height} aria-hidden>
        <g style={fadeIn(shown)}>
          {fill && d && (
            <>
              <AreaGradient id={gradient} color={color} />
              <path d={`${d}L${x(n - 1)},${height}L${x(0)},${height}Z`} fill={`url(#${gradient})`} />
            </>
          )}
          <path d={d} fill="none" stroke={color} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />
          {last >= 0 && <EndDot cx={x(last)} cy={y(values[last]!)} color={color} />}
        </g>
      </svg>
    </div>
  )
}

/** Small bar chart (supports negatives around a zero line). */
export function MiniBars({
  values,
  color,
  height = 44,
  zeroLine = false,
}: {
  values: (number | null)[]
  color: string | ((v: number) => string)
  height?: number
  zeroLine?: boolean
}) {
  const [ref, w] = useWidth<HTMLDivElement>(140)
  const nums = values.filter((v): v is number => v != null)
  const max = Math.max(1, ...nums.map(Math.abs))
  const hasNeg = nums.some((v) => v < 0)
  const n = values.length
  const gap = 4
  const bw = Math.max(2, (w - gap * (n - 1)) / n)
  const base = hasNeg ? height / 2 : height
  const scale = hasNeg ? height / 2 - 2 : height - 2
  return (
    <div ref={ref}>
      <svg width={w} height={height} aria-hidden>
        {zeroLine && <line x1={0} x2={w} y1={base} y2={base} className="stroke-line" strokeWidth={1} />}
        {values.map((v, i) => {
          if (v == null) return <rect key={i} x={i * (bw + gap)} y={base - 2} width={bw} height={2} rx={1} fill="var(--color-track)" />
          const h = Math.max(2, (Math.abs(v) / max) * scale)
          const c = typeof color === 'function' ? color(v) : color
          return <rect key={i} x={i * (bw + gap)} y={v >= 0 ? base - h : base} width={bw} height={h} rx={Math.min(3, bw / 2)} fill={c} />
        })}
      </svg>
    </div>
  )
}

export interface DetailLine {
  values: (number | null)[]
  color: string
  /** Per-point marker. Only 'square' ("holding") is drawn, as an open ring; the line itself has no dots. */
  marker?: (i: number) => 'circle' | 'square' | 'hollow' | null
  width?: number
}

/**
 * Large interactive chart used by the Expenditure / Trend weight detail screens: optional band, a thin secondary
 * line, the main line with a soft area below and a dot on the latest value, solid grid with labels inside on the left.
 */
export function DetailChart({
  dates,
  main,
  secondary,
  band,
  target,
  format,
  height = 300,
  minSpan = 1,
  onHover,
  axis = 'fit',
  granularity = 'D',
}: {
  dates: ISODate[]
  /** Horizontal reference line (e.g. goal weight). Pulled into view with the expanded axis. */
  target?: { value: number; label: string; color: string }
  main: DetailLine
  secondary?: DetailLine
  band?: Band[]
  format(v: number): string
  height?: number
  minSpan?: number
  onHover?(i: number | null): void
  /** 'expanded' shows more context around the data (axis button). */
  axis?: 'fit' | 'expanded'
  granularity?: Granularity
}) {
  const [ref, width] = useWidth<HTMLDivElement>(360)
  const [hover, setHover] = useState<number | null>(null)
  const gradient = useGradientId()
  const shown = useAppear()
  const n = dates.length
  const PAD = CHART_PAD
  const innerW = width - PAD.left - PAD.right
  const innerH = height - PAD.top - PAD.bottom
  const dom = useMemo(
    () =>
      axisDomain(
        [main.values, secondary?.values ?? [], band?.map((b) => b.lo) ?? [], band?.map((b) => b.hi) ?? [], axis === 'expanded' && target ? [target.value] : []],
        axis,
        minSpan,
      ),
    [main.values, secondary?.values, band, minSpan, axis, target],
  )
  if (!dom || !n) return <ChartEmpty ref={ref} height={height} />

  const x = (i: number) => PAD.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW)
  const y = (v: number) => PAD.top + (1 - (v - dom[0]) / (dom[1] - dom[0])) * innerH
  const ticks = niceTicks(dom[0], dom[1], 3)
  const xTicks = n > 1 ? Array.from({ length: 6 }, (_, k) => Math.round((k / 5) * (n - 1))) : [0]
  const showMarkers = n <= 62

  const bandPath = band?.length
    ? `M${band.map((b, i) => `${x(i).toFixed(1)},${y(b.hi).toFixed(1)}`).join('L')}L${[...band]
        .reverse()
        .map((b, k) => `${x(n - 1 - k).toFixed(1)},${y(b.lo).toFixed(1)}`)
        .join('L')}Z`
    : ''

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - PAD.left) / innerW) * (n - 1))))
    setHover(i)
    onHover?.(i)
  }
  const leave = () => {
    setHover(null)
    onHover?.(null)
  }

  const marker = (line: DetailLine, i: number, key: string) => {
    const v = line.values[i]
    const kind = v == null ? null : line.marker?.(i)
    if (v == null || kind !== 'square') return null
    return <circle key={key} cx={x(i)} cy={y(v)} r={3} fill="var(--color-surface)" stroke={line.color} strokeWidth={1.5} />
  }
  const mainPath = linePath(main.values, x, y)
  const last = lastIndex(main.values)
  const baseY = height - PAD.bottom

  return (
    <div ref={ref} className="select-none">
      <svg width={width} height={height} className="touch-pan-y" onPointerDown={onPointer} onPointerMove={onPointer} onPointerLeave={leave}>
        <AreaGradient id={gradient} color={main.color} />
        <GridLines ticks={ticks} y={y} width={width} format={format} />
        <XAxis width={width} height={height} labels={dateLabels(dates, xTicks, x, granularity)} />
        {target && target.value >= dom[0] && target.value <= dom[1] && (
          <g data-testid="chart-target">
            <line x1={0} x2={width} y1={y(target.value)} y2={y(target.value)} stroke="var(--color-text)" strokeOpacity={0.6} strokeWidth={1.5} />
            <text x={width - 4} y={y(target.value) - 5} textAnchor="end" className="text-label" fill={target.color}>
              {target.label}
            </text>
          </g>
        )}
        <g style={fadeIn(shown)}>
          {bandPath && <path d={bandPath} fill={main.color} opacity={0.35} />}
          {mainPath && <path d={`${mainPath}L${x(last)},${baseY}L${x(main.values.findIndex((v) => v != null))},${baseY}Z`} fill={`url(#${gradient})`} />}
          {secondary && (
            <path
              d={linePath(secondary.values, x, y)}
              fill="none"
              stroke={secondary.color}
              strokeWidth={secondary.width ?? 2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          <path d={mainPath} fill="none" stroke={main.color} strokeWidth={main.width ?? 2.25} strokeLinecap="round" strokeLinejoin="round" />
          {showMarkers && main.values.map((_, i) => marker(main, i, `m${i}`))}
          {last >= 0 && hover == null && <EndDot cx={x(last)} cy={y(main.values[last]!)} color={main.color} />}
        </g>
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={baseY} stroke="var(--color-muted)" strokeWidth={1} />
            {main.values[hover] != null && <EndDot cx={x(hover)} cy={y(main.values[hover]!)} color={main.color} r={5} />}
          </g>
        )}
      </svg>
    </div>
  )
}
