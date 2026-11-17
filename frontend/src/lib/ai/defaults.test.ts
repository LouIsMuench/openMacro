import { describe, expect, it } from 'vitest'
import { AI_PROVIDERS, aiBaseUrl, aiEndpoint, DEFAULT_AI_MODEL, defaultAiModel, providerOf } from './defaults'

describe('AI defaults', () => {
  it('recognises the providers by address', () => {
    expect(providerOf(undefined)).toBe('openrouter')
    expect(providerOf('https://openrouter.ai/api/v1/')).toBe('openrouter')
    expect(providerOf(AI_PROVIDERS.openai)).toBe('openai')
    expect(providerOf('http://localhost:11434/v1')).toBe('custom')
    expect(aiBaseUrl('http://localhost:11434/v1/')).toBe('http://localhost:11434/v1')
  })

  it('a default model only on OpenRouter', () => {
    expect(defaultAiModel(undefined)).toBe(DEFAULT_AI_MODEL)
    expect(defaultAiModel(AI_PROVIDERS.openai)).toBe('')
    expect(defaultAiModel('http://localhost:11434/v1')).toBe('')
  })

  it('endpoint: the provider address with the key, or the own server with the sync token', () => {
    expect(aiEndpoint({ route: 'direct', apiKey: 'sk-1', syncToken: 'tok' })).toEqual({ base: AI_PROVIDERS.openrouter, token: 'sk-1' })
    expect(aiEndpoint({ baseUrl: 'http://localhost:11434/v1/', apiKey: null })).toEqual({ base: 'http://localhost:11434/v1', token: null })
    expect(aiEndpoint({ route: 'server', baseUrl: AI_PROVIDERS.openai, apiKey: 'sk-1', serverUrl: 'https://pi.local/api//', syncToken: 'tok' })).toEqual({
      base: 'https://pi.local/api/ai/v1',
      token: 'tok',
    })
    expect(aiEndpoint({ route: 'server' })).toEqual({ base: '/api/ai/v1', token: undefined })
  })
})
