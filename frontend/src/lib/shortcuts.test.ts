import { describe, expect, it } from 'vitest'
import { parseShortcutUrl } from './shortcuts'

describe('app shortcuts', () => {
  it('reads the action from openmacro:// URLs', () => {
    expect(parseShortcutUrl('openmacro://log/weight')).toBe('weight')
    expect(parseShortcutUrl('openmacro://log/scan/')).toBe('scan')
    expect(parseShortcutUrl('OPENMACRO://log/Search?x=1')).toBe('search')
    expect(parseShortcutUrl('openmacro://log/quick')).toBe('quick')
  })

  it('ignores anything else', () => {
    expect(parseShortcutUrl('openmacro://log/delete-everything')).toBeNull()
    expect(parseShortcutUrl('https://example.com/log/weight')).toBeNull()
    expect(parseShortcutUrl('')).toBeNull()
    expect(parseShortcutUrl(undefined)).toBeNull()
  })
})
