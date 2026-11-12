/**
 * The one interface the app talks to an AI provider through (OpenAI-compatible Chat Completions, see
 * platform/ai/openaiCompatible.ts). Types only.
 */
export type JsonSchema = Record<string, unknown>

export interface AiImage {
  mediaType: 'image/jpeg'
  base64: string
}

export interface AiRequest {
  system: string
  text: string
  images?: AiImage[]
  schema: JsonSchema
  schemaName: string
}

export type AiError =
  | 'no-key'
  | 'invalid-key'
  | 'no-credit'
  | 'bad-model'
  | 'rate-limit'
  | 'overloaded'
  | 'offline'
  | 'timeout'
  | 'refused'
  | 'truncated'
  | 'bad-response'
  | 'cancelled'
  | 'server'

export type AiResult = { ok: true; json: unknown } | { ok: false; error: AiError }

export interface AiProvider {
  complete(req: AiRequest, opts: { signal: AbortSignal }): Promise<AiResult>
}
