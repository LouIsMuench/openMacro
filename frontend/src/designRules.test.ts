import { describe, expect, it } from 'vitest'

/**
 * Hard design rules from CLAUDE.md for every component and view: colours only as tokens from src/index.css (no hex,
 * rgb(), color-mix, Tailwind palette colours), no red anywhere, no native confirm(), every number through NumInput
 * (no type="number"), and data colours (protein, carbs, fat, kcal, trend, tdee) never as a focus ring.
 */
const files = import.meta.glob(['./App.tsx', './components/**/*.{ts,tsx}', './views/**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const PALETTE = 'black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const UTILITY = 'bg|text|border|ring|ring-offset|outline|divide|fill|stroke|from|via|to|shadow|accent|caret|decoration|placeholder'

const RULES: { name: string; pattern: RegExp }[] = [
  { name: 'hex colour', pattern: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g },
  { name: 'rgb()', pattern: /\brgba?\(/g },
  { name: 'color-mix', pattern: /color-mix/g },
  { name: 'red', pattern: /\bred\b|-red-/gi },
  { name: 'confirm()', pattern: /\bconfirm\(/g },
  { name: 'type="number"', pattern: /\btype\s*[=:]\s*[{"'`]*number/g },
  { name: 'Tailwind palette colour', pattern: new RegExp(`\\b(?:${UTILITY})-(?:${PALETTE})(?:-\\d+)?\\b`, 'g') },
  { name: 'data colour as focus ring', pattern: /\bfocus(?:-visible|-within)?:(?:ring|outline)-(?:protein|carbs|fat|kcal|trend|tdee)\b/g },
]

/**
 * Known offenders, keyed on file and matched text (never line numbers), each with the number of occurrences found
 * today: a further occurrence fails, a removed one does not. Paket 32 entfernt das.
 */
const ALLOWED: { file: string; match: string; count: number }[] = [
  { file: './components/BarcodeScanner.tsx', match: 'bg-black', count: 1 }, // Paket 32 entfernt das
  { file: './components/DetailStack.tsx', match: 'bg-black', count: 1 }, // Paket 32 entfernt das
  { file: './components/WeightRuler.tsx', match: 'focus-visible:ring-carbs', count: 1 }, // Paket 32 entfernt das
]

/** Blanks block comments (keeping newlines, so line numbers stay right); `//` is left alone because of URLs. */
const stripBlockComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))

type Violation = { file: string; line: number; rule: string; match: string }

function violations(file: string, src: string): Violation[] {
  const code = stripBlockComments(src)
  const allowed = new Map(ALLOWED.filter((a) => a.file === file).map((a) => [a.match, a.count]))
  const found: Violation[] = []
  for (const { name, pattern } of RULES) {
    for (const m of code.matchAll(pattern)) {
      const left = allowed.get(m[0]) ?? 0
      if (left > 0) {
        allowed.set(m[0], left - 1)
        continue
      }
      found.push({ file, line: code.slice(0, m.index).split('\n').length, rule: name, match: m[0] })
    }
  }
  return found
}

const PROBES: Record<string, string> = {
  'hex colour': '<div className="bg-[#ff0000]" />',
  'rgb()': "style={{ color: 'rgb(0 0 0)' }}",
  'color-mix': "background: 'color-mix(in srgb, var(--a), var(--b))'",
  red: 'className="text-red-500"',
  'confirm()': "if (confirm('Delete?')) {}",
  'type="number"': '<input type="number" />',
  'Tailwind palette colour': 'className="bg-white"',
  'data colour as focus ring': 'className="focus:ring-protein"',
}

const rulesHit = (file: string, src: string) => [...new Set(violations(file, src).map((v) => v.rule))]

describe('design rules in components and views', () => {
  it('scans the real files', () => {
    expect(Object.keys(files).length).toBeGreaterThan(60)
    expect(Object.keys(files)).toContain('./App.tsx')
  })

  it('uses only design tokens, no red, no confirm(), no type="number"', () => {
    const found = Object.entries(files).flatMap(([file, src]) => violations(file, src))
    expect(found.map((v) => `${v.file}:${v.line}: ${v.rule}: ${v.match}`)).toEqual([])
  })

  it('every rule has a probe that it catches', () => {
    expect(Object.keys(PROBES).sort()).toEqual(RULES.map((r) => r.name).sort())
    for (const [rule, probe] of Object.entries(PROBES)) {
      expect(rulesHit('./components/Probe.tsx', probe), rule).toContain(rule)
    }
    for (const variant of ['type = "number"', "type: 'number'", 'type={"number"}']) {
      expect(rulesHit('./components/Probe.tsx', variant), variant).toEqual(['type="number"'])
    }
  })

  it('keeps the allow-list narrow', () => {
    expect(violations('./components/Probe.tsx', 'className="bg-black"')).toHaveLength(1)
    expect(violations('./components/BarcodeScanner.tsx', 'className="bg-black"')).toEqual([])
    expect(violations('./components/BarcodeScanner.tsx', 'className="bg-black bg-black/40"')).toHaveLength(1)
    expect(violations('./components/BarcodeScanner.tsx', 'className="bg-white"')).toHaveLength(1)
    expect(violations('./components/Probe.tsx', '/* never red */ className="bg-surface text-text ring-focus"')).toEqual([])
  })
})
