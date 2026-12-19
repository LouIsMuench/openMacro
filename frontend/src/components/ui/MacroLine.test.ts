import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { fmt1 } from '../../lib/format'
import { MacroLine } from './MacroLine'

const text = (html: string) => html.replace(/<[^>]+>/g, '')

describe('MacroLine', () => {
  it('reads "kcal · P · F · C" in one order, colour only on the macro spans', () => {
    const html = renderToStaticMarkup(createElement(MacroLine, { values: { calories: 317.4, protein: 15.2, fat: 7, carbs: 44.6 } }))
    expect(text(html)).toBe('317 kcal · 15 P · 7 F · 45 C')
    expect(html).toContain('<span class="whitespace-nowrap text-protein">15 P</span>')
    expect(html).toContain('<span class="whitespace-nowrap text-fat">7 F</span>')
    expect(html).toContain('<span class="whitespace-nowrap text-carbs">45 C</span>')
    expect(html).not.toContain('text-kcal')
  })

  it('takes another precision for the grams and shows "–" for missing values', () => {
    const html = renderToStaticMarkup(createElement(MacroLine, { values: { calories: null, protein: 1.25, fat: null, carbs: 3 }, format: fmt1 }))
    expect(text(html)).toBe('– kcal · 1.3 P · – F · 3 C')
  })
})
