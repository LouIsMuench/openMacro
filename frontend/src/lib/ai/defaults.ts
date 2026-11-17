/**
 * Provider addresses and model defaults — the only place they are written down.
 * Model IDs checked against GET https://openrouter.ai/api/v1/models on 2026-11-12 (both read images and support
 * structured outputs).
 */
export const AI_PROVIDERS = {
  openrouter: 'https://openrouter.ai/api/v1',
  openai: 'https://api.openai.com/v1',
} as const

export type AiProviderId = keyof typeof AI_PROVIDERS | 'custom'

const DEFAULT_AI_BASE_URL = AI_PROVIDERS.openrouter
/** The default model on OpenRouter. OpenAI and own addresses have no default (field required). */
export const DEFAULT_AI_MODEL = 'anthropic/claude-opus-5.5'
export const AI_TIMEOUT_MS = 45_000
export const AI_MAX_TOKENS = 4000

const trimSlash = (url: string) => url.trim().replace(/\/+$/, '')

/** Which provider an address belongs to (for the settings page and the OpenRouter-only headers). */
export function providerOf(baseUrl: string | undefined): AiProviderId {
  const url = trimSlash(baseUrl || DEFAULT_AI_BASE_URL)
  if (url === AI_PROVIDERS.openrouter) return 'openrouter'
  if (url === AI_PROVIDERS.openai) return 'openai'
  return 'custom'
}

/** The address requests go to (default OpenRouter), without a trailing slash. */
export const aiBaseUrl = (baseUrl: string | undefined) => trimSlash(baseUrl || DEFAULT_AI_BASE_URL)

/** The provider's default model: the OpenRouter default; '' for OpenAI and own addresses. */
export const defaultAiModel = (baseUrl: string | undefined) => (providerOf(baseUrl) === 'openrouter' ? DEFAULT_AI_MODEL : '')

/** Where a request goes and with which token. */
export interface AiConnection {
  route: 'direct' | 'server'
  baseUrl?: string
  /** Direct route: the user's key. */
  apiKey?: string | null
  /** Server route: the sync server (`/api`), which adds the real key, and the sync token for it. */
  serverUrl?: string
  syncToken?: string
}

/** Base address (`…/chat/completions`, `…/models` hang off it) and bearer token of a connection. */
export function aiEndpoint(c: Partial<AiConnection>): { base: string; token: string | null | undefined } {
  return c.route === 'server'
    ? { base: `${(c.serverUrl ?? '/api').replace(/\/+$/, '')}/ai/v1`, token: c.syncToken }
    : { base: aiBaseUrl(c.baseUrl), token: c.apiKey }
}
