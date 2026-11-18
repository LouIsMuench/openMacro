import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { de } from './de'
import { detectLang, loadLang, setLang, t, tn } from './index'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

// Every source file as text (Vite raw import), to find all t('…') / tn(n, '…', '…') calls.
const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!../i18n/**'], { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>

function usedKeys(): { key: string; file: string }[] {
  const out: { key: string; file: string }[] = []
  const lit = String.raw`(['"\x60])((?:\\.|(?!\1).)*)\1`
  const single = new RegExp(String.raw`\bt\(\s*${lit}`, 'g')
  const lit2 = String.raw`(['"\x60])((?:\\.|(?!\3).)*)\3`
  const plural = new RegExp(String.raw`\btn\([^,]+,\s*${lit}\s*,\s*${lit2}`, 'g')
  for (const [file, src] of Object.entries(sources)) {
    for (const m of src.matchAll(single)) out.push({ key: m[2], file })
    for (const m of src.matchAll(plural)) out.push({ key: m[2], file }, { key: m[4], file })
  }
  return out
}

/** Keys the code builds at run time (never written out as one literal); none today. */
const DYNAMIC_KEYS: string[] = []

beforeAll(() => loadLang('de'))

describe('i18n', () => {
  afterEach(() => setLang('en'))

  it('every text used in the code has a German translation', () => {
    const used = usedKeys()
    expect(used.length).toBeGreaterThan(40) // the scan itself works
    expect(used.some((u) => u.key === '{n} entries')).toBe(true) // plural forms are found too
    const missing = used.filter(({ key }) => !(key in de)).map(({ key, file }) => `${file}: ${key}`)
    expect(missing).toEqual([])
  })

  it('every German text is still used in the code', () => {
    // Used = the key appears as a quoted literal somewhere in the sources: in a t() / tn() call or in a table of
    // keys (TKey records, label lists) that is passed to t() later.
    const all = Object.values(sources).join('\n')
    const quoted = (k: string) => ["'", '"', '`'].some((q) => all.includes(q + k + q) || all.includes(q + k.replaceAll("'", "\\'") + q))
    const unused = Object.keys(de).filter((k) => !DYNAMIC_KEYS.includes(k) && !quoted(k))
    expect(unused).toEqual([])
    expect(DYNAMIC_KEYS.filter((k) => !(k in de))).toEqual([])
  })

  it('translations keep the placeholders', () => {
    const wrong = Object.entries(de)
      .filter(([k, v]) => placeholders(k).join() !== placeholders(v).join())
      .map(([k]) => k)
    expect(wrong).toEqual([])
  })

  it('translates, fills placeholders and picks plural forms', () => {
    expect(t('Today')).toBe('Today')
    expect(t('Reading file {i} of {n} …', { i: 1, n: 3 })).toBe('Reading file 1 of 3 …')
    setLang('de')
    expect(t('Today')).toBe('Heute')
    expect(t('Reading file {i} of {n} …', { i: 2, n: 3 })).toBe('Lese Datei 2 von 3 …')
    expect(tn(1, '{n} entry', '{n} entries')).toBe('1 Eintrag')
    expect(tn(1500, '{n} entry', '{n} entries')).toBe('1.500 Einträge')
  })

  it('detects the language from the browser preferences', () => {
    expect(detectLang(['de-DE', 'en'])).toBe('de')
    expect(detectLang(['en-GB', 'de'])).toBe('en')
    expect(detectLang(['fr-FR', 'de-AT'])).toBe('de')
    expect(detectLang(['fr'])).toBe('en')
    expect(detectLang([])).toBe('en')
  })
})

describe('nutrient names', () => {
  it('every nutrient of the catalogue has a German name', async () => {
    const { NUTRIENTS } = await import('../lib/nutrients')
    const { NUTRIENT_LABELS_DE } = await import('./nutrients')
    expect(NUTRIENTS.filter((n) => !(n.label in NUTRIENT_LABELS_DE)).map((n) => n.label)).toEqual([])
  })
})
