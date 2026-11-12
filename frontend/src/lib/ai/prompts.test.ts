import { describe, expect, it } from 'vitest'
import { buildLabelPrompt, buildParsePrompt } from './prompts'
import { LABEL_SCHEMA } from './schemas'

describe('prompts', () => {
  it('label: deterministic, sends only the photos and a fixed text', () => {
    const img = { mediaType: 'image/jpeg' as const, base64: 'AAAA' }
    const a = buildLabelPrompt([img])
    expect(a).toEqual(buildLabelPrompt([img]))
    expect(a.schema).toBe(LABEL_SCHEMA)
    expect(a.images).toEqual([img])
    expect(a.system).toMatch(/Do not guess/)
    expect(buildLabelPrompt([img, img]).text).toMatch(/photo 2 the front/)
  })

  it('parse: only the text and the language, deterministic', () => {
    const a = buildParsePrompt(' 2 Eier, 1 Scheibe Toast ', 'de')
    expect(a).toEqual(buildParsePrompt('2 Eier, 1 Scheibe Toast', 'de'))
    expect(a.text).toBe('App language: de. Text: 2 Eier, 1 Scheibe Toast')
    expect(a.images).toBeUndefined()
    expect(a.system).toMatch(/Do not invent amounts/)
  })
})
