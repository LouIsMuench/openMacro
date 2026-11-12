import { describe, expect, it } from 'vitest'
import { buildLabelPrompt, buildParsePrompt, buildSpeechPrompt } from './prompts'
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

  it('speech: the recording and the language, same schema as parse', () => {
    const audio = { format: 'wav', base64: 'AAAA' }
    const a = buildSpeechPrompt(audio, 'de')
    expect(a).toEqual(buildSpeechPrompt(audio, 'de'))
    expect(a.audio).toEqual(audio)
    expect(a.schema).toBe(buildParsePrompt('x', 'de').schema)
    expect(a.text).toMatch(/^App language: de\./)
    expect(a.system).toMatch(/nothing about food can be heard/)
  })

  it('parse: only the text and the language, deterministic', () => {
    const a = buildParsePrompt(' 2 Eier, 1 Scheibe Toast ', 'de')
    expect(a).toEqual(buildParsePrompt('2 Eier, 1 Scheibe Toast', 'de'))
    expect(a.text).toBe('App language: de. Text: 2 Eier, 1 Scheibe Toast')
    expect(a.images).toBeUndefined()
    expect(a.system).toMatch(/Do not invent amounts/)
  })
})
