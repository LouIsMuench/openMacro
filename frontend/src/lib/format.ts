import { getLang, locale, setUnitLabel, setWeightLabel, t } from '../i18n'
import { daysBetween } from './dates'
import { kgToLb, lbToKg, perKgToPerLb, type UnitSystem } from './units'
import type { ISODate } from './types'

/**
 * Parses user input. Accepts a decimal point or a decimal comma ("85.5", "85,5") in both languages, and
 * thousands separators of the app language: English "1,500" / "1,500.5", German "1.500" / "1.500,5".
 * Empty / invalid → null.
 */
export function parseNum(s: string, lang = getLang()): number | null {
  // Simple arithmetic for amounts: "150/2", "2*80", "3 × 1,5", "500 ÷ 4" (left to right).
  if (/[*×x/÷:]/i.test(s) && /\d/.test(s)) return evalProduct(s, lang)
  return parseSingle(s, lang)
}

/** `a × b ÷ c …` evaluated left to right; null for anything malformed or a division by zero. */
function evalProduct(s: string, lang: string): number | null {
  const tokens = s.replace(/\s/g, '').split(/([*×xX/÷:])/)
  let acc = parseSingle(tokens[0] ?? '', lang)
  for (let i = 1; i < tokens.length; i += 2) {
    const n = parseSingle(tokens[i + 1] ?? '', lang)
    if (acc == null || n == null) return null
    const op = tokens[i]
    if (op === '/' || op === '÷' || op === ':') {
      if (n === 0) return null
      acc /= n
    } else acc *= n
  }
  return acc != null && Number.isFinite(acc) ? Math.round(acc * 1000) / 1000 : null
}

function parseSingle(s: string, lang: string): number | null {
  let v = s.trim().replace(/\s/g, '')
  if (!v) return null
  const [group, decimal] = lang === 'de' ? ['.', ','] : [',', '.']
  const g = group === '.' ? '\\.' : ','
  if (v.includes('.') && v.includes(','))
    v = v.split(group).join('').replace(decimal, '.') // "1,500.5" / "1.500,5"
  else if (new RegExp(`^-?\\d{1,3}(${g}\\d{3})+$`).test(v))
    v = v.split(group).join('') // "1,500" / "1.500"
  else v = v.replace(',', '.') // "85,5" / "85.5"
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export const fmt0 = (n: number | null | undefined) => (n == null ? '–' : Math.round(n).toLocaleString(locale()))

// ---- Energy unit. Everything is stored and calculated in kcal; kJ is only a display and input choice.
export type EnergyUnit = 'kcal' | 'kJ'
export const KJ_PER_KCAL = 4.184
let energy: EnergyUnit = 'kcal'
export function setEnergyUnit(u: EnergyUnit) {
  energy = u
  setUnitLabel(u)
}
/** Unit label ("kcal" or "kJ"). */
export const eu = (): EnergyUnit => energy
/** kcal → the chosen unit (unrounded). */
export const toEnergy = (kcal: number | null | undefined): number | null => (kcal == null ? null : energy === 'kJ' ? kcal * KJ_PER_KCAL : kcal)
/** A value typed in the chosen unit → kcal. */
export const fromEnergy = (v: number): number => (energy === 'kJ' ? v / KJ_PER_KCAL : v)
/** kcal shown in the chosen unit, rounded, without the label. */
export const fmtE = (kcal: number | null | undefined) => fmt0(toEnergy(kcal))
/** kcal as a rounded number in the chosen unit (for inputs and compact displays). */
export const roundE = (kcal: number) => Math.round(toEnergy(kcal)!)
export const fmt1 = (n: number | null | undefined) => (n == null ? '–' : (Math.round(n * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 }))
/** Exactly one decimal ("86.0") — body weight and body fat. */
export const kg1 = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
// ---- Body weight and height. Stored and calculated in kg / cm; lb and ft-in are a display and input choice.
export type WeightUnit = 'kg' | 'lb'
let weightUnit: WeightUnit = 'kg'
export function setUnitSystem(system: UnitSystem) {
  weightUnit = system === 'imperial' ? 'lb' : 'kg'
  setWeightLabel(weightUnit)
}
/** Weight unit label ("kg" or "lb"). */
export const wu = (): WeightUnit => weightUnit
export const isImperial = () => weightUnit === 'lb'
/** kg → the chosen unit (unrounded). Also for weight differences and rates (kg/week → lb/week). */
export const toW = (kg: number | null | undefined): number | null => (kg == null ? null : weightUnit === 'lb' ? kgToLb(kg) : kg)
/** A value typed in the chosen unit → kg. */
export const fromW = (v: number): number => (weightUnit === 'lb' ? lbToKg(v) : v)
/** A weight in the chosen unit with exactly one decimal ("86.0", "189.6"), without the label. */
export const fmtW = (kg: number | null | undefined) => kg1(toW(kg))
/** A weight change or rate in the chosen unit, up to one decimal. */
export const fmtW1 = (kg: number | null | undefined) => fmt1(toW(kg))
/** Grams per kg body weight shown per kg or per lb. */
export const perW = (gPerKg: number) => (weightUnit === 'lb' ? perKgToPerLb(gPerKg) : gPerKg)
/** Value with an explicit sign and a typographic minus ("+120", "−45", "0"), formatted by `f`; `zero` prefixes 0 (e.g. "±0"). */
export const signed = (v: number, f: (n: number) => string = fmt0, zero = '') => (v > 0 ? `+${f(v)}` : v < 0 ? `−${f(-v)}` : `${zero}${f(0)}`)

/** Amount with sensible precision for its size (3.2 mg · 45 mg · 1,250 mg). */
export function fmtAmount(v: number, unit: string): string {
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : v >= 1 ? 1 : 2
  return `${v.toLocaleString(locale(), { maximumFractionDigits: digits })} ${unit === 'mcg' ? 'µg' : unit}`
}

/** The message of a caught error (anything thrown, not only `Error`). */
export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

export function isoToLocalDate(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(y, m - 1, day)
}

const DATE_STYLES = {
  /** "Sep 18" */
  short: { day: 'numeric', month: 'short' },
  /** "Sep 18, 2026" */
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  /** "Fri, Sep 18" */
  weekday: { weekday: 'short', day: 'numeric', month: 'short' },
  /** "Fri, Sep 18, 2026" */
  weekdayYear: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  /** "Friday, September 18, 2026" */
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  /** "September 2026" */
  month: { month: 'long', year: 'numeric' },
  /** "Sep 26" (chart ticks) */
  monthShort: { month: 'short', year: '2-digit' },
  /** "Fri" */
  dayName: { weekday: 'short' },
  /** "F" */
  dayLetter: { weekday: 'narrow' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

export type DateStyle = keyof typeof DATE_STYLES
const formatters = new Map<string, Intl.DateTimeFormat>()

/** Formats an ISO date in one of the app's date styles (formatters are created once and reused). */
export function formatDate(d: ISODate, style: DateStyle): string {
  const key = `${locale()}|${style}`
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale(), DATE_STYLES[style])
    formatters.set(key, f)
  }
  return f.format(isoToLocalDate(d))
}

/** "Today" / "Yesterday" / "Tomorrow", otherwise "Fri, Sep 18". */
export function formatDayLabel(d: ISODate, today: ISODate): string {
  const diff = daysBetween(today, d)
  if (diff === 0) return t('Today')
  if (diff === -1) return t('Yesterday')
  if (diff === 1) return t('Tomorrow')
  return formatDate(d, 'weekday')
}

/** A day's weigh-ins as "07:12 82.1 · 21:40 83.0" in the chosen unit (imported ones marked "↓"). */
export function readingsText(readings: { at: string | null; kg: number; src?: string }[]): string {
  return readings.map((r) => `${r.at ? `${r.at} ` : ''}${fmtW(r.kg)}${r.src ? ' ↓' : ''}`).join(' · ')
}
