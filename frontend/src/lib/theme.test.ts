import { describe, expect, it } from 'vitest'
import { isLightTheme, resolveTheme } from './theme'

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
