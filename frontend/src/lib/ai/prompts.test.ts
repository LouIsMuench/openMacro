import { describe, expect, it } from 'vitest'
import { buildLabelPrompt } from './prompts'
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
})
