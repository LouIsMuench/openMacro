import { describe, expect, it } from 'vitest'
import { aiErrorText } from './errors'
import type { AiError } from './provider'

describe('aiErrorText', () => {
  it('has a plain text for every error except a cancel', () => {
    const all: AiError[] = [
      'no-key',
      'invalid-key',
      'no-credit',
      'bad-model',
      'no-audio',
      'rate-limit',
      'overloaded',
      'offline',
      'timeout',
      'refused',
      'truncated',
      'bad-response',
      'server',
    ]
    for (const e of all) expect(aiErrorText(e)).toMatch(/\.$/)
    expect(aiErrorText('cancelled')).toBeNull()
    expect(aiErrorText('overloaded')).toBe(aiErrorText('server'))
    expect(aiErrorText('refused')).toBe(aiErrorText('truncated'))
  })
})
