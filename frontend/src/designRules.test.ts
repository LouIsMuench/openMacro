import { describe, expect, it } from 'vitest'

/**
 * Hard design rules from CLAUDE.md for every component and view: colours only as tokens from src/index.css (no hex,
 * rgb(), color-mix, Tailwind palette colours), no red anywhere, no native confirm(), every number through NumInput
 * (no type="number"), and data colours (protein, carbs, fat, kcal, trend, tdee) never as a focus ring.
 */
const files = import.meta.glob(['./components/**/*.tsx', './views/**/*.tsx'], {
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
  { name: 'type="number"', pattern: /type=["'{`]*number/g },
  { name: 'Tailwind palette colour', pattern: new RegExp(`\\b(?:${UTILITY})-(?:${PALETTE})(?:-\\d+)?\\b`, 'g') },
  { name: 'data colour as focus ring', pattern: /\bfocus(?:-visible|-within)?:(?:ring|outline)-(?:protein|carbs|fat|kcal|trend|tdee)\b/g },
]

/** Known offenders, keyed on file and matched text (never line numbers). Paket 32 entfernt das. */
const ALLOWED: { file: string; match: string }[] = [
  { file: './components/BarcodeScanner.tsx', match: 'bg-black' }, // Paket 32 entfernt das
  { file: './components/DetailStack.tsx', match: 'bg-black' }, // Paket 32 entfernt das
  { file: './components/WeightRuler.tsx', match: 'focus-visible:ring-carbs' }, // Paket 32 entfernt das
]

/** Blanks block comments (keeping newlines, so line numbers stay right); `//` is left alone because of URLs. */
const stripBlockComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))

function violations(file: string, src: string): string[] {
  const code = stripBlockComments(src)
  const found: string[] = []
  for (const { name, pattern } of RULES) {
    for (const m of code.matchAll(pattern)) {
      if (ALLOWED.some((a) => a.file === file && a.match === m[0])) continue
      const line = code.slice(0, m.index).split('\n').length
      found.push(`${file}:${line}: ${name}: ${m[0]}`)
    }
  }
  return found
}

describe('design rules in components and views', () => {
  it('scans the real files', () => {
    expect(Object.keys(files).length).toBeGreaterThan(50)
  })

  it('uses only design tokens, no red, no confirm(), no type="number"', () => {
    expect(Object.entries(files).flatMap(([file, src]) => violations(file, src))).toEqual([])
  })

  it('catches each rule and keeps the allow-list narrow', () => {
    const bad = [
      '<div className="bg-[#ff0000]" />',
      "style={{ color: 'rgb(0 0 0)' }}",
      "background: 'color-mix(in srgb, red, blue)'",
      'className="text-red-500"',
      "if (confirm('Delete?')) {}",
      '<input type="number" />',
      'className="bg-white text-gray-400"',
      'className="focus:ring-protein"',
    ].join('\n')
    expect(violations('./components/Probe.tsx', bad).length).toBeGreaterThanOrEqual(9)
    expect(violations('./components/Probe.tsx', 'className="bg-black"')).toHaveLength(1)
    expect(violations('./components/BarcodeScanner.tsx', 'className="bg-black"')).toEqual([])
    expect(violations('./components/BarcodeScanner.tsx', 'className="bg-white"')).toHaveLength(1)
    expect(violations('./components/Probe.tsx', '/* never red */ className="bg-surface text-text ring-focus"')).toEqual([])
  })
})
