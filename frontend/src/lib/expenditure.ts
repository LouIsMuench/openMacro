import { DEFAULT_BASELINE_STEPS, MIN_VALID_STEPS } from './cleaning'

export interface ExpenditureParams {
  /** Rolling window length in days. */
  windowK: number
  /** Minimum valid logged calorie days inside the window. */
  minLoggedDays: number
  /** Learning rate for the first `initPhaseDays` cumulative logged days. */
  betaInit: number
  betaSteady: number
  initPhaseDays: number
  /** Damped kcal per kg of tissue change. */
  rho: number
  /** Max |change| of baseTdee per day (kcal). */
  maxDailyStep: number
  /** Net kcal per step deviation from baseline. */
  stepGamma: number
  baselineSteps: number
  /** Days over which the trend-weight slope is measured (clamped to t). */
  lookback: number
  /** Earliest t at which updates may happen. */
  warmupDays: number
  /**
   * TrackerApp-style holding rule: update only if the last `holdWindowDays` days contain at least
   * `minNutritionDaysPerWindow` logged days and `minWeighInsPerWindow` weigh-ins. 0 disables a check.
   */
  holdWindowDays: number
  minNutritionDaysPerWindow: number
  minWeighInsPerWindow: number
}

export const DEFAULT_EXPENDITURE_PARAMS: ExpenditureParams = {
  windowK: 14,
  minLoggedDays: 5,
  betaInit: 0.0579,
  betaSteady: 0.0105,
  initPhaseDays: 35,
  rho: 5250,
  maxDailyStep: 10.2,
  stepGamma: 0.032,
  baselineSteps: DEFAULT_BASELINE_STEPS,
  lookback: 13,
  warmupDays: 7,
  holdWindowDays: 7,
  minNutritionDaysPerWindow: 3,
  minWeighInsPerWindow: 1,
}

export interface ExpenditureInput {
  /** Contiguous daily trend weight (kg). */
  trendWeight: (number | null)[]
  /** Daily calories; `null` for unlogged / partial days that must not feed the model. */
  calories: (number | null)[]
  /** Daily steps; `null` for unrecorded / sanitized days. */
  steps: (number | null)[]
  /** Days with an actual scale weigh-in (needed for the weigh-in holding check). */
  weighIns?: boolean[]
  /** Expenditure on day 0 (e.g. Mifflin-St Jeor × activity, or a carried-over value). */
  initialTdee: number
}

export interface ExpenditureResult {
  /** Standard V3 expenditure, rounded for display. */
  baseTdee: number[]
  /** baseTdee + today's step deviation adjustment, rounded. */
  stepInformedTdee: number[]
  /** Whether the model updated (true) or froze ("holding", false) on each day. */
  updated: boolean[]
  /** The unsmoothed window estimate (avgCal − ρ·ΔTW − step term) on update days, else null. */
  raw: (number | null)[]
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/** Expenditure Engine V3 with step-informed feedforward (see CLAUDE.md §2.3). */
export function computeExpenditure(input: ExpenditureInput, params: Partial<ExpenditureParams> = {}): ExpenditureResult {
  const p = { ...DEFAULT_EXPENDITURE_PARAMS, ...params }
  const { trendWeight, calories, steps, initialTdee, weighIns } = input
  const n = trendWeight.length
  const stepsAt = (i: number) => {
    const s = steps[i]
    return s != null && s >= MIN_VALID_STEPS ? s : null
  }
  const stepAdj = (s: number) => p.stepGamma * (s - p.baselineSteps)

  const base: number[] = new Array(n)
  const updated: boolean[] = new Array(n).fill(false)
  const raw: (number | null)[] = new Array(n).fill(null)
  let cumLogged = calories[0] != null ? 1 : 0
  base[0] = initialTdee

  for (let t = 1; t < n; t++) {
    if (calories[t] != null) cumLogged++
    const lo = Math.max(0, t - p.windowK + 1)
    const cals: number[] = []
    const stp: number[] = []
    for (let i = lo; i <= t; i++) {
      if (calories[i] != null) cals.push(calories[i]!)
      const s = stepsAt(i)
      if (s != null) stp.push(s)
    }

    const lb = Math.min(p.lookback, t)
    const twNow = trendWeight[t],
      twThen = trendWeight[t - lb]
    // Weekly holding rule (see params).
    let recentCal = 0,
      recentWeigh = 0
    for (let i = Math.max(0, t - p.holdWindowDays + 1); i <= t; i++) {
      if (calories[i] != null) recentCal++
      if (weighIns?.[i]) recentWeigh++
    }
    const weeklyOk = recentCal >= p.minNutritionDaysPerWindow && (!weighIns || recentWeigh >= p.minWeighInsPerWindow)
    if (cals.length >= p.minLoggedDays && weeklyOk && t >= p.warmupDays && twNow != null && twThen != null) {
      const avgCal = mean(cals)
      const avgSteps = stp.length ? mean(stp) : p.baselineSteps
      const deltaTw = (twNow - twThen) / lb
      const rawBase = avgCal - p.rho * deltaTw - stepAdj(avgSteps)
      const beta = cumLogged <= p.initPhaseDays ? p.betaInit : p.betaSteady
      const proposed = beta * rawBase + (1 - beta) * base[t - 1]
      base[t] = base[t - 1] + clamp(proposed - base[t - 1], -p.maxDailyStep, p.maxDailyStep)
      updated[t] = true
      raw[t] = rawBase
    } else {
      base[t] = base[t - 1]
    }
  }

  return {
    baseTdee: base.map(Math.round),
    stepInformedTdee: base.map((b, t) => Math.round(b + stepAdj(stepsAt(t) ?? p.baselineSteps))),
    updated,
    raw,
  }
}
