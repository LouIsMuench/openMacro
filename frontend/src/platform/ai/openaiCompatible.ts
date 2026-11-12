import { AI_MAX_TOKENS, AI_TIMEOUT_MS, aiBaseUrl, providerOf } from '../../lib/ai/defaults'
import type { AiError, AiProvider, AiRequest, AiResult } from '../../lib/ai/provider'

/**
 * OpenAI-compatible Chat Completions (OpenRouter, OpenAI, Ollama, LM Studio …) with a plain `fetch` — no SDK.
 * Loaded with import() only when an AI feature starts. Checked against the OpenRouter and OpenAI docs on
 * 2026-11-12: `response_format: json_schema` (strict), image parts as data URLs, errors as `{ error: { code,
 * message } }` — on OpenRouter also with HTTP 200 and no `choices` when the provider failed after the headers.
 */
export interface ProviderOptions {
  baseUrl?: string
  apiKey?: string | null
  model: string
  route?: 'direct' | 'server'
  /** Server route: the sync server (`/api`), which adds the real key, and the sync token for it. */
  serverUrl?: string
  syncToken?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

type Body = Record<string, unknown>
type Attempt = { status: number; body: Body | null } | { failed: AiError }

const RETRY_STATUS = (s: number) => s === 429 || s >= 500

/** HTTP status (or OpenRouter's error code in a 200 body) → AI error. */
export function statusToError(status: number, message = ''): AiError {
  if (status === 401) return 'invalid-key'
  // OpenRouter also answers 403 for a moderation flag or a guardrail: that is a refusal, not a key problem.
  if (status === 403) return /moderat|guardrail|flag/i.test(message) ? 'refused' : 'invalid-key'
  if (status === 402) return 'no-credit'
  if (status === 408) return 'timeout'
  if (status === 429) return 'rate-limit'
  if (status === 502 || status === 503 || status === 529) return 'overloaded'
  if (status >= 500) return 'server'
  // The model (or every provider of it) takes no audio: "does not support audio", "No endpoints … input audio" …
  if ((status === 400 || status === 404 || status === 415 || status === 422) && /audio|modalit/i.test(message)) return 'no-audio'
  if ((status === 400 || status === 404) && /model/i.test(message)) return 'bad-model'
  return 'bad-response'
}

/** The answer's text as JSON (code fences around it are removed). */
export function parseContent(content: unknown): unknown {
  if (typeof content !== 'string') return undefined
  const t = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  try {
    return JSON.parse(t)
  } catch {
    return undefined
  }
}

const errorMessage = (body: Body | null) => {
  const e = body?.error
  if (e && typeof e === 'object') return String((e as Body).message ?? '')
  return typeof e === 'string' ? e : ''
}

export function createOpenAiCompatibleProvider(o: ProviderOptions): AiProvider {
  const viaServer = o.route === 'server'
  const base = viaServer ? `${(o.serverUrl ?? '/api').replace(/\/+$/, '')}/ai/v1` : aiBaseUrl(o.baseUrl)
  const openRouter = !viaServer && providerOf(o.baseUrl) === 'openrouter'
  const doFetch = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const token = viaServer ? o.syncToken : o.apiKey

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (openRouter) {
    if (typeof location !== 'undefined' && /^https?:/.test(location.origin)) headers['HTTP-Referer'] = location.origin
    headers['X-Title'] = 'openMacro'
  }

  function body(req: AiRequest, jsonObject: boolean): Body {
    const parts: Body[] = (req.images ?? []).map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mediaType};base64,${i.base64}` } }))
    if (req.audio) parts.push({ type: 'input_audio', input_audio: { data: req.audio.base64, format: req.audio.format } })
    parts.push({ type: 'text', text: req.text })
    const system = jsonObject ? `${req.system}\n\nAnswer with one JSON object that matches this JSON schema:\n${JSON.stringify(req.schema)}` : req.system
    return {
      model: o.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: parts },
      ],
      response_format: jsonObject ? { type: 'json_object' } : { type: 'json_schema', json_schema: { name: req.schemaName, strict: true, schema: req.schema } },
      max_tokens: AI_MAX_TOKENS,
      // OpenRouter: only route to providers of this model that support structured output.
      ...(openRouter && !jsonObject ? { provider: { require_parameters: true } } : {}),
    }
  }

  async function attempt(payload: Body, signal: AbortSignal, timeout: AbortSignal): Promise<Attempt> {
    try {
      const res = await doFetch(`${base}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(payload), signal })
      let parsed: Body | null = null
      try {
        parsed = (await res.json()) as Body
      } catch {
        parsed = null
      }
      return { status: res.status, body: parsed }
    } catch (e) {
      if (timeout.aborted) return { failed: 'timeout' }
      if (signal.aborted) return { failed: 'cancelled' }
      return { failed: e instanceof TypeError ? 'offline' : 'server' }
    }
  }

  /** Status of an attempt, with OpenRouter's error-in-a-200-body turned into its code. */
  const effectiveStatus = (a: { status: number; body: Body | null }) => {
    const err = a.body?.error
    if (a.status === 200 && err && typeof err === 'object') {
      const code = Number((err as Body).code)
      return Number.isFinite(code) && code >= 400 ? code : 502
    }
    return a.status
  }

  async function send(payload: Body, signal: AbortSignal, timeout: AbortSignal): Promise<Attempt> {
    let a = await attempt(payload, signal, timeout)
    // One retry, only for 429 / 5xx.
    if (!('failed' in a) && RETRY_STATUS(effectiveStatus(a))) a = await attempt(payload, signal, timeout)
    return a
  }

  return {
    async complete(req: AiRequest, { signal }: { signal: AbortSignal }): Promise<AiResult> {
      if (!token) return { ok: false, error: 'no-key' }
      if (signal.aborted) return { ok: false, error: 'cancelled' }
      const timeout = AbortSignal.timeout(o.timeoutMs ?? AI_TIMEOUT_MS)
      const both = AbortSignal.any([signal, timeout])

      let a = await send(body(req, false), both, timeout)
      if ('failed' in a) return { ok: false, error: a.failed }
      let status = effectiveStatus(a)
      // A provider that does not know json_schema: once more as json_object, the schema in the system text.
      if (status === 400 && /response_format|json_schema|structured/i.test(errorMessage(a.body))) {
        a = await send(body(req, true), both, timeout)
        if ('failed' in a) return { ok: false, error: a.failed }
        status = effectiveStatus(a)
      }
      if (status !== 200) return { ok: false, error: statusToError(status, errorMessage(a.body)) }

      const choice = (a.body?.choices as Body[] | undefined)?.[0]
      const message = choice?.message as Body | undefined
      if (!choice || !message) return { ok: false, error: 'bad-response' }
      if (message.refusal || choice.finish_reason === 'content_filter') return { ok: false, error: 'refused' }
      if (choice.finish_reason === 'length') return { ok: false, error: 'truncated' }
      const json = parseContent(message.content)
      return json === undefined ? { ok: false, error: 'bad-response' } : { ok: true, json }
    },
  }
}
