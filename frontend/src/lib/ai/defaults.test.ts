import { describe, expect, it } from 'vitest'
import { AI_PROVIDERS, aiBaseUrl, aiModel, CHEAP_AI_MODEL, DEFAULT_AI_MODEL, providerOf } from './defaults'

describe('AI defaults', () => {
  it('recognises the providers by address', () => {
    expect(providerOf(undefined)).toBe('openrouter')
    expect(providerOf('https://openrouter.ai/api/v1/')).toBe('openrouter')
    expect(providerOf(AI_PROVIDERS.openai)).toBe('openai')
    expect(providerOf('http://localhost:11434/v1')).toBe('custom')
    expect(aiBaseUrl('http://localhost:11434/v1/')).toBe('http://localhost:11434/v1')
  })

  it('uses the "accurate" model on OpenRouter unless one is chosen; no default elsewhere', () => {
    expect(aiModel(undefined)).toBe(DEFAULT_AI_MODEL)
    expect(aiModel({ model: ` ${CHEAP_AI_MODEL} ` })).toBe(CHEAP_AI_MODEL)
    expect(aiModel({ baseUrl: AI_PROVIDERS.openai })).toBe('')
    expect(aiModel({ baseUrl: AI_PROVIDERS.openai, model: 'gpt-x' })).toBe('gpt-x')
  })
})
