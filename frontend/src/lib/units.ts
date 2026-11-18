/**
 * Metric / imperial body measurements. Everything is stored and calculated in kg and cm; pounds and
 * feet + inches are only a display and input choice (like kJ for energy, see lib/format).
 */

export type UnitSystem = 'metric' | 'imperial'

/** Exact by definition (international avoirdupois pound). */
export const KG_PER_LB = 0.45359237
export const LB_PER_KG = 1 / KG_PER_LB
export const CM_PER_IN = 2.54
export const IN_PER_FT = 12
/** Body weights outside this range (kg) are treated as typos or wrong units when importing. */
export const MIN_KG = 20
export const MAX_KG = 400
/** Every import keeps a body weight from MIN_KG to MAX_KG, both bounds included. */
export const isPlausibleKg = (kg: number) => kg >= MIN_KG && kg <= MAX_KG

export const kgToLb = (kg: number) => kg * LB_PER_KG
export const lbToKg = (lb: number) => lb * KG_PER_LB

/** Height in whole feet and inches (inches rounded to `inchStep`, carried into feet at 12). */
export function cmToFtIn(cm: number, inchStep = 1): { ft: number; inch: number } {
  const totalIn = Math.round(cm / CM_PER_IN / inchStep) * inchStep
  const ft = Math.floor(totalIn / IN_PER_FT)
  const inch = Math.round((totalIn - ft * IN_PER_FT) * 1000) / 1000
  return { ft, inch }
}

/** Feet + inches → cm (null when nothing usable was entered, or inches are outside 0–11.x). */
export function ftInToCm(ft: number | null, inch: number | null): number | null {
  if (ft == null && inch == null) return null
  const f = ft ?? 0
  const i = inch ?? 0
  if (!Number.isFinite(f) || !Number.isFinite(i) || f < 0 || i < 0 || i >= IN_PER_FT) return null
  const cm = (f * IN_PER_FT + i) * CM_PER_IN
  return cm > 0 ? Math.round(cm * 10) / 10 : null
}

/**
 * Protein and fat targets are stored per kg body weight. In pounds the same target is shown per lb:
 * 2.2 g/kg ≈ 1.0 g/lb.
 */
export const perKgToPerLb = (gPerKg: number) => gPerKg * KG_PER_LB
