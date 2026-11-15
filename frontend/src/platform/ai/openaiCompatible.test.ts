import { describe, expect, it, vi } from 'vitest'
import { PING_SCHEMA } from '../../lib/ai/schemas'
import { createOpenAiCompatibleProvider, parseContent, statusToError } from './openaiCompatible'

type Call = { url: string; init: RequestInit; body: Record<string, unknown> }
type Reply = { status?: number; body?: unknown } | Error

/** fetch stand-in: answers the queued replies in order and records every call. */
function fakeFetch(...replies: Reply[]) {
  const calls: Call[] = []
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) })
    const r = replies.shift() ?? { status: 500, body: {} }
    if (r instanceof Error) throw r
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { impl, calls }
}

const ok = (content: string, extra: Record<string, unknown> = {}) => ({
  body: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content, ...extra } }] },
})
const req = { system: 'sys', text: 'ping', schema: PING_SCHEMA, schemaName: 'ping' }
const signal = () => new AbortController().signal

describe('OpenAI-compatible adapter', () => {
  it('sends the request in the documented form (OpenRouter)', async () => {
    const f = fakeFetch(ok('{"ok":true}'))
    const p = createOpenAiCompatibleProvider({ apiKey: 'sk-1', model: 'anthropic/claude-opus-5.5', fetchImpl: f.impl })
    const r = await p.complete({ ...req, images: [{ mediaType: 'image/jpeg', base64: 'AAAA' }] }, { signal: signal() })
    expect(r).toEqual({ ok: true, json: { ok: true } })
    const { url, init, body } = f.calls[0]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-1')
    expect((init.headers as Record<string, string>)['X-Title']).toBe('openMacro')
    expect(body).toMatchObject({
      model: 'anthropic/claude-opus-5.5',
      max_tokens: 4000,
      response_format: { type: 'json_schema', json_schema: { name: 'ping', strict: true, schema: PING_SCHEMA } },
      provider: { require_parameters: true },
    })
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('tools')
    const messages = body.messages as { role: string; content: unknown }[]
    expect(messages[0]).toEqual({ role: 'system', content: 'sys' })
    expect(messages[1].content).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } },
      { type: 'text', text: 'ping' },
    ])
  })

  it('audio is sent as an input_audio part before the text', async () => {
    const f = fakeFetch(ok('{"ok":true}'))
    const p = createOpenAiCompatibleProvider({ apiKey: 'sk-1', model: 'm', fetchImpl: f.impl })
    await p.complete({ ...req, audio: { format: 'wav', base64: 'UklGRg==' } }, { signal: signal() })
    const messages = f.calls[0].body.messages as { content: unknown }[]
    expect(messages[1].content).toEqual([
      { type: 'input_audio', input_audio: { data: 'UklGRg==', format: 'wav' } },
      { type: 'text', text: 'ping' },
    ])
  })

  it('never sends the app address (HTTP-Referer) to the provider', async () => {
    vi.stubGlobal('location', { origin: 'https://my-openmacro.example' })
    try {
      const f = fakeFetch(ok('{"ok":true}'))
      await createOpenAiCompatibleProvider({ apiKey: 'sk-1', model: 'm', fetchImpl: f.impl }).complete(req, { signal: signal() })
      const headers = f.calls[0].init.headers as Record<string, string>
      expect(headers['X-Title']).toBe('openMacro')
      expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('http-referer')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('OpenAI and own addresses: no OpenRouter headers or provider field; the server route uses the sync token', async () => {
    const f = fakeFetch(ok('{"ok":true}'), ok('{"ok":true}'), ok('{"ok":true}'))
    await createOpenAiCompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-2', model: 'gpt-x', fetchImpl: f.impl }).complete(req, {
      signal: signal(),
    })
    await createOpenAiCompatibleProvider({ baseUrl: 'http://localhost:11434/v1/', apiKey: 'x', model: 'llava', fetchImpl: f.impl }).complete(req, {
      signal: signal(),
    })
    await createOpenAiCompatibleProvider({ route: 'server', serverUrl: '/api/', syncToken: 'tok', model: 'm', fetchImpl: f.impl }).complete(req, {
      signal: signal(),
    })
    expect(f.calls.map((c) => c.url)).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'http://localhost:11434/v1/chat/completions',
      '/api/ai/v1/chat/completions',
    ])
    expect(f.calls[0].body).not.toHaveProperty('provider')
    expect((f.calls[0].init.headers as Record<string, string>)['X-Title']).toBeUndefined()
    expect((f.calls[2].init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })

  it('without a key: no request, "no-key"', async () => {
    const f = fakeFetch()
    expect(await createOpenAiCompatibleProvider({ apiKey: null, model: 'm', fetchImpl: f.impl }).complete(req, { signal: signal() })).toEqual({
      ok: false,
      error: 'no-key',
    })
    expect(f.calls).toHaveLength(0)
  })

  it('falls back to json_object once when json_schema is not supported', async () => {
    const f = fakeFetch({ status: 400, body: { error: { code: 400, message: 'response_format json_schema is not supported' } } }, ok('{"ok":false}'))
    const r = await createOpenAiCompatibleProvider({ baseUrl: 'http://localhost:11434/v1', apiKey: 'x', model: 'm', fetchImpl: f.impl }).complete(req, {
      signal: signal(),
    })
    expect(r).toEqual({ ok: true, json: { ok: false } })
    expect(f.calls[1].body.response_format).toEqual({ type: 'json_object' })
    expect(((f.calls[1].body.messages as { content: string }[])[0].content as string).includes('"ok"')).toBe(true)
  })

  it('maps every status to an error, retrying once only for 429 / 5xx', async () => {
    const cases: [number, string, string, number][] = [
      [401, '', 'invalid-key', 1],
      [403, '', 'invalid-key', 1],
      [403, 'Input was flagged by moderation', 'refused', 1],
      [402, '', 'no-credit', 1],
      [408, '', 'timeout', 1],
      [429, '', 'rate-limit', 2],
      [502, '', 'overloaded', 2],
      [503, '', 'overloaded', 2],
      [529, '', 'overloaded', 2],
      [500, '', 'server', 2],
      [400, 'model xyz is not a valid model ID', 'bad-model', 1],
      [404, 'The model `gpt-9` does not exist', 'bad-model', 1],
      [400, 'something else', 'bad-response', 1],
      [400, 'This model does not support audio input', 'no-audio', 1],
      [404, 'No endpoints found that support input audio', 'no-audio', 1],
      [422, 'Unsupported modalities: audio', 'no-audio', 1],
    ]
    for (const [status, message, error, calls] of cases) {
      const reply = { status, body: { error: { code: status, message } } }
      const f = fakeFetch(reply, reply)
      const r = await createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: f.impl }).complete(req, { signal: signal() })
      expect(r, `${status} ${message}`).toEqual({ ok: false, error })
      expect(f.calls, `${status}`).toHaveLength(calls)
    }
    expect(statusToError(504)).toBe('server')
  })

  it('a retry that succeeds is used', async () => {
    const f = fakeFetch({ status: 429, body: {} }, ok('{"ok":true}'))
    expect(await createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: f.impl }).complete(req, { signal: signal() })).toEqual({
      ok: true,
      json: { ok: true },
    })
  })

  it('reads OpenRouter errors in a 200 body', async () => {
    const reply = { status: 200, body: { error: { code: 402, message: 'Insufficient credits' } } }
    const f = fakeFetch(reply)
    expect(await createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: f.impl }).complete(req, { signal: signal() })).toEqual({
      ok: false,
      error: 'no-credit',
    })
    const g = fakeFetch({ status: 200, body: { error: { message: 'provider died' } } }, { status: 200, body: { error: { message: 'again' } } })
    expect(await createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: g.impl }).complete(req, { signal: signal() })).toEqual({
      ok: false,
      error: 'overloaded',
    })
  })

  it('refusal, content filter, truncation, fenced and broken JSON', async () => {
    const run = async (r: Reply) =>
      createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(r).impl }).complete(req, { signal: signal() })
    expect(await run(ok('', { refusal: 'I cannot help' }))).toEqual({ ok: false, error: 'refused' })
    expect(await run({ body: { choices: [{ finish_reason: 'content_filter', message: { content: '' } }] } })).toEqual({ ok: false, error: 'refused' })
    expect(await run({ body: { choices: [{ finish_reason: 'length', message: { content: '{"ok":' } }] } })).toEqual({ ok: false, error: 'truncated' })
    expect(await run(ok('```json\n{"ok":true}\n```'))).toEqual({ ok: true, json: { ok: true } })
    expect(await run(ok('not json'))).toEqual({ ok: false, error: 'bad-response' })
    expect(await run({ body: { choices: [] } })).toEqual({ ok: false, error: 'bad-response' })
    expect(parseContent(42)).toBeUndefined()
  })

  it('no network, timeout and cancel', async () => {
    const offline = await createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(new TypeError('Failed to fetch')).impl }).complete(
      req,
      { signal: signal() },
    )
    expect(offline).toEqual({ ok: false, error: 'offline' })

    const hang = ((_: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch
    const timedOut = await createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: hang, timeoutMs: 20 }).complete(req, { signal: signal() })
    expect(timedOut).toEqual({ ok: false, error: 'timeout' })

    const ctrl = new AbortController()
    const pending = createOpenAiCompatibleProvider({ apiKey: 'k', model: 'm', fetchImpl: hang }).complete(req, { signal: ctrl.signal })
    ctrl.abort()
    expect(await pending).toEqual({ ok: false, error: 'cancelled' })
  })
})
