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
    expect(tn(1, '{n} day', '{n} days')).toBe('1 Tag')
    expect(tn(1500, '{n} day', '{n} days')).toBe('1.500 Tage')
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
