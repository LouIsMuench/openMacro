import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Read from disk: the Tailwind plugin rewrites `?raw` CSS imports, so the tokens would no longer be verbatim.
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf-8')

/** WCAG contrast of every theme, read straight from index.css so the test cannot drift from the tokens. */

type Tokens = Record<string, string>
const THEMES = ['dark', 'light', 'navy', 'sand'] as const
type Theme = (typeof THEMES)[number]

const DATA = ['kcal', 'protein', 'carbs', 'fat', 'trend', 'tdee'] as const
const MACROS = ['kcal', 'protein', 'carbs', 'fat'] as const

/**
 * Pairs that are deliberately not checked.
 * - navy `--color-line` / `--color-edge` are `transparent` (depth comes from surfaces, not lines).
 * - navy `--color-accent` (#732f16) is only ever a fill behind `--color-on-accent`, never a line or text on a surface.
 * - sand `--color-fat` (#4a6b82) is a fixed brand value that must not be adjusted; as text on the sand background it
 *   stays below 4.5 : 1.
 */
const EXCEPTIONS = new Set<string>(['navy:accent-on-surface', 'sand:fat-text-on-bg'])

function block(selector: string): string {
  const start = css.indexOf(selector)
  if (start < 0) throw new Error(`block not found: ${selector}`)
  const open = css.indexOf('{', start)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i)
  }
  throw new Error(`unterminated block: ${selector}`)
}

function declarations(body: string): Tokens {
  const out: Tokens = {}
  for (const m of body.matchAll(/(--color-[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].replace(/\/\*.*?\*\//g, '').trim()
  return out
}

const base = declarations(block('@theme'))
const overrides: Record<Theme, Tokens> = {
  dark: {},
  light: declarations(block(':root[data-theme="light"]')),
  navy: declarations(block(':root[data-theme="navy"]')),
  sand: declarations(block(':root[data-theme="sand"]')),
}

function resolve(theme: Theme, name: string, depth = 0): string {
  const value = overrides[theme][`--color-${name}`] ?? base[`--color-${name}`]
  if (value === undefined) throw new Error(`${theme}: --color-${name} missing`)
  const ref = value.match(/^var\(--color-([a-z0-9-]+)\)$/)
  if (ref) {
    if (depth > 5) throw new Error('var loop')
    return resolve(theme, ref[1], depth + 1)
  }
  return value
}

function rgb(hex: string): [number, number, number] {
  const m = hex.match(/^#([0-9a-f]{6})$/i)
  if (!m) throw new Error(`not a hex colour: ${hex}`)
  const n = Number.parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const c = (theme: Theme, name: string) => resolve(theme, name)
const ratio = (theme: Theme, fg: string, bg: string) => contrast(c(theme, fg), c(theme, bg))

describe.each(THEMES)('contrast: %s', (theme) => {
  it('text and muted on bg and surface reach 4.5 : 1', () => {
    for (const fg of ['text', 'muted']) for (const bg of ['bg', 'surface']) expect(ratio(theme, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
  })

  it('data colours as text on bg and surface reach 4.5 : 1', () => {
    for (const fg of DATA)
      for (const bg of ['bg', 'surface']) {
        if (EXCEPTIONS.has(`${theme}:${fg}-text-on-${bg}`)) continue
        expect(ratio(theme, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
  })

  it('data colours as graphics on surface reach 3 : 1', () => {
    for (const fg of DATA) expect(ratio(theme, fg, 'surface'), `${fg} on surface`).toBeGreaterThanOrEqual(3)
  })

  it('on-accent on accent reaches 4.5 : 1', () => {
    expect(ratio(theme, 'on-accent', 'accent')).toBeGreaterThanOrEqual(4.5)
  })

  it('ink on every macro colour reaches 4.5 : 1', () => {
    for (const m of MACROS) expect(ratio(theme, `on-${m}`, m), `on-${m} on ${m}`).toBeGreaterThanOrEqual(4.5)
  })

  it('accent as graphic on surface reaches 3 : 1 (except documented cases)', () => {
    if (EXCEPTIONS.has(`${theme}:accent-on-surface`)) return
    expect(ratio(theme, 'accent', 'surface')).toBeGreaterThanOrEqual(3)
  })
})

describe('token table', () => {
  it('on-* tokens follow ink in every theme', () => {
    for (const theme of THEMES) for (const m of MACROS) expect(c(theme, `on-${m}`)).toBe(c(theme, 'ink'))
  })
  it('sand keeps its fixed fat blue', () => {
    expect(c('sand', 'fat').toLowerCase()).toBe('#4a6b82')
  })
})
