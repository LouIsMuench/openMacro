import 'fake-indexeddb/auto'
import { clear } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PING_SCHEMA } from '../../lib/ai/schemas'
import { useStore } from '../../store/useStore'
import { clearAiKey, setAiKey } from '../secrets'
import { aiAvailable, aiRoute } from './index'
import { NeedsConsentError, runAi } from './run'

const req = { system: 's', text: 't', schema: PING_SCHEMA, schemaName: 'x' }
const reply = (content: unknown) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }] }), { status: 200 }))

beforeEach(async () => {
  await clear()
  await clearAiKey()
  useStore.getState().updateSettings({ ai: { enabled: true }, syncMode: 'local' })
})
afterEach(() => vi.unstubAllGlobals())

describe('runAi', () => {
  it('asks for consent first (except the key test)', async () => {
    await expect(runAi('parse', req, new AbortController().signal)).rejects.toBeInstanceOf(NeedsConsentError)
    // ping without key: no consent needed, answers no-key without a request
    const f = reply({ ok: true })
    vi.stubGlobal('fetch', f)
    expect(await runAi('ping', req, new AbortController().signal)).toEqual({ ok: false, error: 'no-key' })
    expect(f).not.toHaveBeenCalled()
  })

  it('validates the answer: valid passes, invalid is bad-response, foreign ids are dropped', async () => {
    useStore.getState().updateSettings({ ai: { enabled: true, consentAt: 1 } })
    await setAiKey('sk-test-123456')
    vi.stubGlobal('fetch', reply({ hourHint: null, items: [{ name: 'Ei', quantity: 2, unit: 'piece', alternatives: [] }] }))
    const parsed = await runAi('parse', req, new AbortController().signal)
    expect(parsed.ok && parsed.value.items[0].name).toBe('Ei')

    vi.stubGlobal('fetch', reply({ nothing: true }))
    expect(await runAi('parse', req, new AbortController().signal)).toEqual({ ok: false, error: 'bad-response' })

    vi.stubGlobal('fetch', reply({ suggestions: [{ title: 'A', reason: '', parts: [{ id: 'x', grams: 10 }] }] }))
    const s = await runAi('suggest', req, new AbortController().signal, { candidateIds: new Set(['y']) })
    expect(s).toEqual({ ok: true, value: { suggestions: [] } })
  })
})

describe('AI availability', () => {
  it('needs the module on, a connection and a key (or the server route while syncing with a server)', () => {
    expect(aiAvailable(undefined, 'direct', true, true)).toBe(false)
    expect(aiAvailable({ enabled: true }, 'direct', true, false)).toBe(false)
    expect(aiAvailable({ enabled: true }, 'direct', false, true)).toBe(false)
    expect(aiAvailable({ enabled: true }, 'direct', true, true)).toBe(true)
    expect(aiAvailable({ enabled: true }, 'server', true, false)).toBe(true)
    expect(aiRoute({ ai: { enabled: true, route: 'server' }, syncMode: 'local' })).toBe('direct')
    expect(aiRoute({ ai: { enabled: true, route: 'server' }, syncMode: 'server' })).toBe('server')
  })
})
