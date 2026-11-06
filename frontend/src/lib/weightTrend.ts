export const TREND_ALPHA = 0.1

const round2 = (v: number) => Math.round(v * 100) / 100

/**
 * Fill gaps in a contiguous daily weight series: linear interpolation between known weigh-ins,
 * forward-fill after the last one, back-fill before the first one.
 * Returns all-null if there is no weigh-in at all.
 */
export function interpolateWeights(weights: (number | null)[]): (number | null)[] {
  const known = weights.flatMap((w, i) => (w != null && Number.isFinite(w) ? [i] : []))
  if (!known.length) return weights.map(() => null)
  const out = new Array<number>(weights.length)
  for (let i = 0; i <= known[0]; i++) out[i] = weights[known[0]]!
  for (let k = 1; k < known.length; k++) {
    const a = known[k - 1],
      b = known[k]
    const wa = weights[a]!,
      wb = weights[b]!
    for (let i = a + 1; i <= b; i++) out[i] = wa + ((wb - wa) * (i - a)) / (b - a)
  }
  for (let i = known[known.length - 1] + 1; i < weights.length; i++) out[i] = weights[known[known.length - 1]]!
  return out
}

/**
 * EWMA trend weight over a contiguous daily grid.
 * trend[0] = wInterp[0] (or `initialTrend` when continuing an existing trend);
 * trend[t] = α·wInterp[t] + (1-α)·trend[t-1]. Output rounded to 2 decimals.
 */
export function computeTrendWeight(
  weights: (number | null)[],
  { alpha = TREND_ALPHA, initialTrend }: { alpha?: number; initialTrend?: number | null } = {},
): (number | null)[] {
  const w = interpolateWeights(weights)
  if (w[0] == null) return w
  const out: number[] = []
  let prev = initialTrend ?? (w[0] as number)
  for (let t = 0; t < w.length; t++) {
    const x = w[t] as number
    // Unrounded state is carried forward; only the output is rounded.
    prev = t === 0 && initialTrend == null ? x : alpha * x + (1 - alpha) * prev
    out.push(round2(prev))
  }
  return out
}
