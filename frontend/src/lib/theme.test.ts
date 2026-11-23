import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  COLOR_KEYS,
  contrastRatio,
  CUSTOM_COLOR_PROPS,
  customColorVars,
  isHexColor,
  isLightTheme,
  mixHex,
  onColor,
  resolveTheme,
  THEME_COLORS,
  type ResolvedTheme,
} from './theme'

describe('themes', () => {
  it('automatic choices follow the system, fixed ones do not', () => {
    expect(resolveTheme(undefined, true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('brand', true)).toBe('navy')
    expect(resolveTheme('brand', false)).toBe('sand')
    expect(resolveTheme('sand', true)).toBe('sand')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('knows which themes are light', () => {
    expect(['dark', 'light', 'navy', 'sand'].filter((t) => isLightTheme(t as never))).toEqual(['light', 'sand'])
  })
})

describe('own colours', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf-8')
  const block = (selector: string) => {
    const open = css.indexOf('{', css.indexOf(selector))
    return css.slice(open, css.indexOf('}', open))
  }
  const value = (body: string, name: string) => body.match(new RegExp(`--color-${name}\\s*:\\s*(#[0-9a-f]{6})`, 'i'))?.[1]
  const BLOCKS: Record<ResolvedTheme, string> = {
    dark: '@theme',
    light: ':root[data-theme="light"]',
    navy: ':root[data-theme="navy"]',
    sand: ':root[data-theme="sand"]',
  }

  it('default colours equal the theme tokens in index.css', () => {
    for (const [theme, selector] of Object.entries(BLOCKS) as [ResolvedTheme, string][]) {
      for (const [key, hex] of Object.entries(THEME_COLORS[theme])) expect(value(block(selector), key), `${theme} ${key}`).toBe(hex)
    }
  })

  it('the selection tint of the default accent is close to the theme’s own', () => {
    for (const [theme, selector] of Object.entries(BLOCKS) as [ResolvedTheme, string][]) {
      const own = value(block(selector), 'select')!
      const mixed = mixHex(THEME_COLORS[theme].accent, THEME_COLORS[theme].surface, 0.16)
      expect(contrastRatio(own, mixed), theme).toBeLessThan(1.1)
    }
  })

  it('contrast, text colour and mixing', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#777777')).toBe(1)
    expect(onColor('#ffe066')).toBe('#151312')
    expect(onColor('#1d3a8a')).toBe('#ffffff')
    expect(mixHex('#ffffff', '#000000', 0.5)).toBe('#808080')
    expect(mixHex('#123456', '#abcdef', 1)).toBe('#123456')
  })

  it('variables only for valid colours of the active theme, with text and tint', () => {
    expect(customColorVars(undefined, 'dark')).toEqual({})
    const vars = customColorVars({ dark: { accent: '#2E7D32', protein: 'red', fat: '#12345' }, light: { carbs: '#000000' } }, 'dark')
    expect(vars).toEqual({ '--color-accent': '#2e7d32', '--color-on-accent': '#ffffff', '--color-select': mixHex('#2e7d32', '#1e1b19', 0.16) })
    expect(Object.keys(customColorVars({ light: { carbs: '#000000' } }, 'light'))).toEqual(['--color-carbs', '--color-on-carbs'])
    for (const k of Object.keys(customColorVars({ sand: Object.fromEntries(COLOR_KEYS.map((c) => [c, '#abcdef'])) }, 'sand')))
      expect(CUSTOM_COLOR_PROPS).toContain(k)
  })

  it('accepts only #rrggbb', () => {
    expect(['#a1b2c3', '#A1B2C3'].every(isHexColor)).toBe(true)
    expect(['#abc', 'red', 'url(x)', '#a1b2c3;}', null, 3].some(isHexColor)).toBe(false)
  })
})
