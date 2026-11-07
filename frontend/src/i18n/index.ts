// Type only: the German dictionary itself is loaded on demand (loadLang), so English users don't download it.
import type { de } from './de'

/**
 * Tiny i18n layer. Keys are the English texts themselves (readable in code, English needs no dictionary);
 * `de.ts` maps every key to German. `t()` only accepts keys that exist in the German dictionary, and
 * i18n.test.ts scans the source so no `t('…')` call can miss a translation.
 *
 * Placeholders: `t('{n} days left', { n: 3 })`. Plurals: `tn(n, '{n} day', '{n} days')`.
 * The language is a device-local setting (default: the browser language); App loads the dictionary, then
 * re-mounts on change.
 */
export type Lang = 'en' | 'de'
export type TKey = keyof typeof de

/** All views use t() (Planung.md 7.1); false would pin the app to English and hide the switch. */
export const I18N_READY = true

let dictDe: Record<string, string> | null = null
/** True when the dictionary for `lang` is available (English needs none). */
export const isLangLoaded = (lang: Lang) => lang === 'en' || dictDe != null
/** Loads the dictionary for `lang` (a separate chunk). */
export async function loadLang(lang: Lang): Promise<void> {
  if (lang === 'de' && !dictDe) dictDe = (await import('./de')).de
}

export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
]

/** The first of the browser's preferred languages that the app supports; English otherwise. */
export function detectLang(languages: readonly string[] = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])): Lang {
  for (const l of languages) {
    const code = l?.toLowerCase().slice(0, 2)
    if (code === 'de' || code === 'en') return code
  }
  return 'en'
}

let current: Lang = 'en'
const listeners = new Set<() => void>()

export const getLang = () => current
/** BCP 47 locale for numbers and dates. */
export const locale = () => (current === 'de' ? 'de-DE' : 'en-US')

export function setLang(lang: Lang) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang
  if (lang === current) return
  current = lang
  for (const l of listeners) l()
}
export function onLangChange(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Energy unit label for the {unit} placeholder ("kcal" or "kJ"), set by lib/format setEnergyUnit. */
let unitLabel = 'kcal'
export const setUnitLabel = (u: string) => {
  unitLabel = u
}
/** Body-weight unit label for the {wu} placeholder ("kg" or "lb"), set by lib/format setWeightUnit. */
let weightLabel = 'kg'
export const setWeightLabel = (u: string) => {
  weightLabel = u
}

const fill = (s: string, vars?: Record<string, string | number>) => {
  const all: Record<string, string | number> = { unit: unitLabel, wu: weightLabel, ...vars }
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in all ? String(all[k]) : m))
}

export function t(key: TKey, vars?: Record<string, string | number>): string {
  return fill(current === 'de' && dictDe ? (dictDe[key] ?? key) : key, vars)
}

/** Singular / plural by `n` (both forms are keys); `{n}` is filled in. */
export function tn(n: number, one: TKey, other: TKey, vars?: Record<string, string | number>): string {
  return t(Math.abs(n) === 1 ? one : other, { n: n.toLocaleString(locale()), ...vars })
}
