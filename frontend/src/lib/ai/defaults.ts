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

export const DEFAULT_AI_BASE_URL = AI_PROVIDERS.openrouter
/** "Accurate" (default) and "Cheap" on OpenRouter. OpenAI and own addresses have no default (field required). */
export const DEFAULT_AI_MODEL = 'anthropic/claude-opus-5.5'
export const CHEAP_AI_MODEL = 'anthropic/claude-haiku-5.5'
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

/** The model to use: the chosen one, else the OpenRouter default; '' when OpenAI / an own address has none. */
export function aiModel(settings: { baseUrl?: string; model?: string } | undefined): string {
  const chosen = settings?.model?.trim()
  if (chosen) return chosen
  return providerOf(settings?.baseUrl) === 'openrouter' ? DEFAULT_AI_MODEL : ''
}
