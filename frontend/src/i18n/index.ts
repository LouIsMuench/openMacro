import { de } from './de'

/**
 * Tiny i18n layer. Keys are the English texts themselves (readable in code, English needs no dictionary);
 * `de.ts` maps every key to German. `t()` only accepts keys that exist in the German dictionary, and
 * i18n.test.ts scans the source so no `t('…')` call can miss a translation.
 *
 * Placeholders: `t('{n} days left', { n: 3 })`. Plurals: `tn(n, '{n} day', '{n} days')`.
 * The language is a device-local setting (default: the browser language); App re-mounts on change.
 */
export type Lang = 'en' | 'de'
export type TKey = keyof typeof de

/**
 * German is only partly translated (Planung.md 7.1, continued in a later phase). Until then the app runs in
 * English and the language switch is hidden; set to true once every view uses t().
 */
export const I18N_READY = false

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

const fill = (s: string, vars?: Record<string, string | number>) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s)

export function t(key: TKey, vars?: Record<string, string | number>): string {
  return fill(current === 'de' ? de[key] : key, vars)
}

/** Singular / plural by `n` (both forms are keys); `{n}` is filled in. */
export function tn(n: number, one: TKey, other: TKey, vars?: Record<string, string | number>): string {
  return t(Math.abs(n) === 1 ? one : other, { n: n.toLocaleString(locale()), ...vars })
}
