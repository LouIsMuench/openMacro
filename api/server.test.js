import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { atomicWrite, createServer, maxBodyBytesFrom } from './server.js'

describe('MAX_BODY_MB parsing', () => {
  const MB = 1024 * 1024
  it('falls back to 50 MB for missing, empty, non-numeric or non-positive values', () => {
    for (const raw of [undefined, '', '  ', 'abc', '50MB', 'NaN', 'Infinity', '0', '-5']) {
      assert.equal(maxBodyBytesFrom(raw), 50 * MB, `MAX_BODY_MB=${JSON.stringify(raw)}`)
    }
  })
  it('uses a valid number', () => {
    assert.equal(maxBodyBytesFrom('2'), 2 * MB)
    assert.equal(maxBodyBytesFrom('0.5'), 0.5 * MB)
  })
})

async function start(opts) {
  const dataDir = await mkdtemp(join(tmpdir(), 'openmacro-api-'))
  const server = createServer({ dataDir, ...opts })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    dataDir,
    base,
    req: (path, init) => fetch(base + path, init),
    async close() {
      await new Promise((r) => server.close(r))
      await rm(dataDir, { recursive: true, force: true })
    },
  }
}

const post = (body, headers = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
})

describe('sync server (no auth via ALLOW_NO_TOKEN, CORS *)', () => {
  let s
  before(async () => (s = await start({ syncToken: '', allowNoToken: true, corsOrigin: '*' })))
  after(() => s.close())

  it('reports health', async () => {
    const res = await s.req('/api/health')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true })
  })

  it('returns 404 before any state was stored', async () => {
    assert.equal((await s.req('/api/state')).status, 404)
  })

  it('stores and returns state, persisting to state.json without temp leftovers', async () => {
    const state = { schemaVersion: 1, updatedAt: 1000, days: { '2024-04-10': { scaleWeight: 82.7 } } }
    const res = await s.req('/api/state', post(state))
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true, updatedAt: 1000 })

    assert.deepEqual(await (await s.req('/api/state')).json(), state)
    assert.deepEqual(JSON.parse(await readFile(join(s.dataDir, 'state.json'), 'utf8')), state)
    assert.deepEqual(await readdir(s.dataDir), ['state.json'])
  })

  it('rejects an older state with 409 and returns the server copy', async () => {
    const res = await s.req('/api/state', post({ schemaVersion: 1, updatedAt: 500, days: {} }))
    assert.equal(res.status, 409)
    const body = await res.json()
    assert.equal(body.error, 'conflict')
    assert.equal(body.state.updatedAt, 1000)
  })

  it('accepts an older state with ?force=1', async () => {
    assert.equal((await s.req('/api/state?force=1', post({ schemaVersion: 1, updatedAt: 500, days: {} }))).status, 200)
    assert.equal((await (await s.req('/api/state')).json()).updatedAt, 500)
  })

  it('rejects a newer state that was not based on the stored one (?base=)', async () => {
    const at = (updatedAt) => post({ schemaVersion: 1, updatedAt, days: {} })
    assert.equal((await s.req('/api/state?force=1', at(600))).status, 200)
    const res = await s.req('/api/state?base=500', at(900))
    assert.equal(res.status, 409)
    assert.equal((await res.json()).state.updatedAt, 600)
    assert.equal((await s.req('/api/state?base=600', at(900))).status, 200)
  })

  it('validates payloads', async () => {
    assert.equal((await s.req('/api/state', post('{nope'))).status, 400)
    assert.equal((await s.req('/api/state', post({ days: {} }))).status, 400)
    assert.equal((await s.req('/api/state', post([1, 2]))).status, 400)
  })

  it('answers CORS preflight and sets CORS headers', async () => {
    const res = await s.req('/api/state', { method: 'OPTIONS', headers: { Origin: 'https://x.github.io' } })
    assert.equal(res.status, 204)
    assert.equal(res.headers.get('access-control-allow-origin'), '*')
    assert.match(res.headers.get('access-control-allow-headers'), /Authorization/)
  })

  it('returns 404 / 405 for unknown routes and methods', async () => {
    assert.equal((await s.req('/api/nope')).status, 404)
    assert.equal((await s.req('/api/state', { method: 'DELETE' })).status, 405)
  })
})

describe('sync server (bearer token, restricted CORS, body limit)', () => {
  let s
  before(async () => (s = await start({ syncToken: 's3cret', corsOrigin: 'https://me.github.io', maxBodyBytes: 1024 })))
  after(() => s.close())

  it('requires the bearer token for /api/state but not /api/health', async () => {
    assert.equal((await s.req('/api/state')).status, 401)
    assert.equal((await s.req('/api/state', { headers: { Authorization: 'Bearer wrong' } })).status, 401)
    assert.equal((await s.req('/api/state', { headers: { Authorization: 'Bearer s3cret' } })).status, 404)
    assert.equal((await s.req('/api/health')).status, 200)
  })

  it('only echoes allowed origins', async () => {
    const ok = await s.req('/api/health', { headers: { Origin: 'https://me.github.io' } })
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://me.github.io')
    const other = await s.req('/api/health', { headers: { Origin: 'https://evil.example' } })
    assert.equal(other.headers.get('access-control-allow-origin'), null)
  })

  it('rejects oversized bodies with 413', async () => {
    const big = { schemaVersion: 1, updatedAt: 1, pad: 'x'.repeat(4096) }
    const res = await s.req('/api/state', post(big, { Authorization: 'Bearer s3cret' })).catch(() => null)
    // The server may reset the socket after replying; either a 413 or a reset counts as rejected.
    if (res) assert.equal(res.status, 413)
  })
})

describe('sync server (secure defaults)', () => {
  let s
  before(async () => (s = await start({ syncToken: '', allowNoToken: false, corsOrigin: '' })))
  after(() => s.close())

  it('refuses /api/state with 503 when no SYNC_TOKEN is configured', async () => {
    const get = await s.req('/api/state')
    assert.equal(get.status, 503)
    assert.deepEqual(await get.json(), { error: 'sync_token_missing' })
    assert.equal((await s.req('/api/state', post({ schemaVersion: 1, updatedAt: 1 }))).status, 503)
    assert.deepEqual(await readdir(s.dataDir), [])
  })

  it('still answers /api/health', async () => {
    assert.equal((await s.req('/api/health')).status, 200)
  })

  it('sends no Access-Control-Allow-Origin for foreign origins', async () => {
    const res = await s.req('/api/health', { headers: { Origin: 'https://evil.example' } })
    assert.equal(res.headers.get('access-control-allow-origin'), null)
    const pre = await s.req('/api/state', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })
    assert.equal(pre.headers.get('access-control-allow-origin'), null)
  })
})

describe('sync server (corrupt state.json)', () => {
  let s
  before(async () => (s = await start({ syncToken: 't', corsOrigin: '' })))
  after(() => s.close())
  const auth = { Authorization: 'Bearer t' }

  it('answers GET with 500 corrupt_state instead of serving garbage', async () => {
    await writeFile(join(s.dataDir, 'state.json'), '{kaputt')
    const res = await s.req('/api/state', { headers: auth })
    assert.equal(res.status, 500)
    assert.deepEqual(await res.json(), { error: 'corrupt_state' })
  })

  it('accepts a POST, sets the broken file aside and writes valid JSON', async () => {
    const state = { schemaVersion: 1, updatedAt: 7, days: {} }
    const res = await s.req('/api/state', post(state, auth))
    assert.equal(res.status, 200)
    assert.deepEqual(JSON.parse(await readFile(join(s.dataDir, 'state.json'), 'utf8')), state)
    const files = await readdir(s.dataDir)
    const aside = files.find((f) => f.startsWith('state.json.corrupt-'))
    assert.ok(aside, `no .corrupt- file in ${files}`)
    assert.equal(await readFile(join(s.dataDir, aside), 'utf8'), '{kaputt')
    assert.equal((await s.req('/api/state', { headers: auth })).status, 200)
  })
})

describe('atomicWrite', () => {
  it('creates parent dirs and replaces the file atomically', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'openmacro-aw-'))
    const file = join(dir, 'nested', 'state.json')
    await atomicWrite(file, '{"a":1}')
    await atomicWrite(file, '{"a":2}')
    assert.equal(await readFile(file, 'utf8'), '{"a":2}')
    assert.deepEqual(await readdir(join(dir, 'nested')), ['state.json'])
    await rm(dir, { recursive: true, force: true })
  })
})

describe('AI route (optional, key stays on the server)', () => {
  const token = 'sync-token-123'
  const auth = { Authorization: `Bearer ${token}` }
  const seen = []
  let provider
  let providerUrl
  let s

  before(async () => {
    // A stand-in provider that records what it receives.
    const { createServer: http } = await import('node:http')
    provider = http((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        if (req.method === 'GET') {
          seen.push({ url: req.url, authorization: req.headers.authorization })
          res.writeHead(200, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ data: [{ id: 'a/b' }] }))
        }
        seen.push({ url: req.url, authorization: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) })
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }] }))
      })
    })
    await new Promise((r) => provider.listen(0, '127.0.0.1', r))
    providerUrl = `http://127.0.0.1:${provider.address().port}/v1`
  })
  after(() => new Promise((r) => provider.close(r)))

  const ask = (srv, headers = auth) => srv.req('/api/ai/v1/chat/completions', post({ model: 'from-app', messages: [{ role: 'user', content: 'ping' }] }, headers))

  it('answers 503 without AI_API_KEY', async () => {
    s = await start({ syncToken: token, aiBaseUrl: providerUrl })
    const res = await ask(s)
    assert.equal(res.status, 503)
    assert.deepEqual(await res.json(), { error: 'ai_key_missing' })
    await s.close()
  })

  it('answers 401 without or with a wrong token', async () => {
    s = await start({ syncToken: token, aiApiKey: 'sk-server', aiBaseUrl: providerUrl })
    assert.equal((await ask(s, {})).status, 401)
    assert.equal((await ask(s, { Authorization: 'Bearer nope' })).status, 401)
    assert.equal(seen.length, 0)
    await s.close()
  })

  it('forwards with the server key instead of the sync token; the model stays the app’s', async () => {
    s = await start({ syncToken: token, aiApiKey: 'sk-server', aiBaseUrl: providerUrl })
    const res = await ask(s)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type'), /application\/json/)
    assert.equal((await res.json()).choices[0].message.content, '{"ok":true}')
    const last = seen.at(-1)
    assert.equal(last.url, '/v1/chat/completions')
    assert.equal(last.authorization, 'Bearer sk-server')
    assert.equal(last.body.model, 'from-app')
    // Only POST
    assert.equal((await s.req('/api/ai/v1/chat/completions', { headers: auth })).status, 405)
    await s.close()
  })

  it('passes the model list through with the server key (GET only, token required)', async () => {
    s = await start({ syncToken: token, aiApiKey: 'sk-server', aiBaseUrl: providerUrl })
    assert.equal((await s.req('/api/ai/v1/models')).status, 401)
    const res = await s.req('/api/ai/v1/models', { headers: auth })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { data: [{ id: 'a/b' }] })
    assert.equal(seen.at(-1).url, '/v1/models')
    assert.equal(seen.at(-1).authorization, 'Bearer sk-server')
    assert.equal((await s.req('/api/ai/v1/models', post({}, auth))).status, 405)
    await s.close()
  })

  it('ALLOW_NO_TOKEN does not open the AI routes (503 sync_token_missing, provider never reached)', async () => {
    s = await start({ syncToken: '', allowNoToken: true, aiApiKey: 'sk-server', aiBaseUrl: providerUrl })
    const before = seen.length
    const chat = await ask(s, {})
    assert.equal(chat.status, 503)
    assert.deepEqual(await chat.json(), { error: 'sync_token_missing' })
    const models = await s.req('/api/ai/v1/models')
    assert.equal(models.status, 503)
    assert.deepEqual(await models.json(), { error: 'sync_token_missing' })
    assert.equal(seen.length, before)
    // /api/state stays open as configured
    assert.equal((await s.req('/api/state')).status, 404)
    await s.close()
  })

  it('AI_MODEL overrides the model; /api/state is unchanged', async () => {
    s = await start({ syncToken: token, aiApiKey: 'sk-server', aiBaseUrl: providerUrl, aiModel: 'operator/model' })
    await ask(s)
    assert.equal(seen.at(-1).body.model, 'operator/model')
    const state = { schemaVersion: 1, updatedAt: 5, days: {} }
    assert.equal((await s.req('/api/state', post(state, auth))).status, 200)
    assert.deepEqual(await (await s.req('/api/state', { headers: auth })).json(), state)
    assert.equal((await s.req('/api/state')).status, 401)
    await s.close()
  })

  it('normalises trailing slashes on the route and on AI_BASE_URL', async () => {
    s = await start({ syncToken: token, aiApiKey: 'sk-server', aiBaseUrl: `${providerUrl}//` })
    try {
      const models = await s.req('/api/ai/v1/models/', { headers: auth })
      assert.equal(models.status, 200)
      assert.equal(seen.at(-1).url, '/v1/models')
      const chat = await s.req('/api/ai/v1/chat/completions/', post({ model: 'm', messages: [] }, auth))
      assert.equal(chat.status, 200)
      assert.equal(seen.at(-1).url, '/v1/chat/completions')
    } finally {
      await s.close()
    }
  })
})

describe('AI route error paths (no internet: closed local port / silent local server)', () => {
  const token = 't'
  const auth = { Authorization: `Bearer ${token}` }
  const chatBody = post({ model: 'x', messages: [{ role: 'user', content: 'ping' }] }, auth)

  it('answers 502 ai_unreachable when the provider port is closed (chat and models)', async () => {
    const { createServer: http } = await import('node:http')
    const tmp = http()
    await new Promise((r) => tmp.listen(0, '127.0.0.1', r))
    const port = tmp.address().port
    await new Promise((r) => tmp.close(r))
    const s = await start({ syncToken: token, aiApiKey: 'k', aiBaseUrl: `http://127.0.0.1:${port}/v1` })
    try {
      const chat = await s.req('/api/ai/v1/chat/completions', chatBody)
      assert.equal(chat.status, 502)
      assert.deepEqual(await chat.json(), { error: 'ai_unreachable' })
      const models = await s.req('/api/ai/v1/models', { headers: auth })
      assert.equal(models.status, 502)
      assert.deepEqual(await models.json(), { error: 'ai_unreachable' })
    } finally {
      await s.close()
    }
  })

  it('answers 504 ai_timeout when the provider never answers (chat and models)', async () => {
    const { createServer: http } = await import('node:http')
    let hits = 0
    const silent = http(() => {
      hits++ // accept the request, never respond
    })
    await new Promise((r) => silent.listen(0, '127.0.0.1', r))
    const s = await start({ syncToken: token, aiApiKey: 'k', aiBaseUrl: `http://127.0.0.1:${silent.address().port}/v1`, aiTimeoutMs: 400 })
    try {
      const chat = await s.req('/api/ai/v1/chat/completions', chatBody)
      assert.equal(chat.status, 504)
      assert.deepEqual(await chat.json(), { error: 'ai_timeout' })
      const models = await s.req('/api/ai/v1/models', { headers: auth })
      assert.equal(models.status, 504)
      assert.deepEqual(await models.json(), { error: 'ai_timeout' })
      assert.equal(hits, 2)
    } finally {
      await s.close()
      silent.closeAllConnections()
      await new Promise((r) => silent.close(r))
    }
  })

  it('with AI_MODEL set, rejects a non-JSON or non-object body with 400 before calling the provider', async () => {
    const { createServer: http } = await import('node:http')
    let hits = 0
    const provider = http((_req, res) => {
      hits++
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end('{}')
    })
    await new Promise((r) => provider.listen(0, '127.0.0.1', r))
    const s = await start({ syncToken: token, aiApiKey: 'k', aiBaseUrl: `http://127.0.0.1:${provider.address().port}/v1`, aiModel: 'op/model' })
    try {
      for (const body of ['{nope', '[1,2]', 'null', '"text"']) {
        const res = await s.req('/api/ai/v1/chat/completions', post(body, auth))
        assert.equal(res.status, 400, `body ${body}`)
        assert.deepEqual(await res.json(), { error: 'invalid_json' })
      }
      assert.equal(hits, 0)
      // Without AI_MODEL the body is passed through unparsed (pinned: no 400 there).
      const raw = await start({ syncToken: token, aiApiKey: 'k', aiBaseUrl: `http://127.0.0.1:${provider.address().port}/v1` })
      try {
        assert.equal((await raw.req('/api/ai/v1/chat/completions', post('{nope', auth))).status, 200)
        assert.equal(hits, 1)
      } finally {
        await raw.close()
      }
    } finally {
      await s.close()
      await new Promise((r) => provider.close(r))
    }
  })
})

describe('sync server (path normalisation and concurrent writes)', () => {
  let s
  before(async () => (s = await start({ syncToken: '', allowNoToken: true })))
  after(() => s.close())

  it('treats trailing slashes like the bare path', async () => {
    assert.equal((await s.req('/api/health/')).status, 200)
    assert.equal((await s.req('/api/health///')).status, 200)
    assert.equal((await s.req('/api/state/', post({ schemaVersion: 1, updatedAt: 1 }))).status, 200)
    assert.equal((await (await s.req('/api/state//')).json()).updatedAt, 1)
  })

  it('two parallel POSTs: the newer updatedAt is stored, whatever order they arrive in', async () => {
    for (const [first, second] of [
      [100, 200],
      [400, 300],
    ]) {
      const [a, b] = await Promise.all([
        s.req('/api/state', post({ schemaVersion: 1, updatedAt: first })),
        s.req('/api/state', post({ schemaVersion: 1, updatedAt: second })),
      ])
      const newer = Math.max(first, second)
      const [newerRes, olderRes] = first === newer ? [a, b] : [b, a]
      assert.equal(newerRes.status, 200)
      // The older one is either written first and then overwritten (200), or refused after the newer one (409).
      assert.ok([200, 409].includes(olderRes.status), `older status ${olderRes.status}`)
      if (olderRes.status === 409) assert.equal((await olderRes.json()).state.updatedAt, newer)
      assert.equal((await (await s.req('/api/state')).json()).updatedAt, newer)
      assert.deepEqual(await readdir(s.dataDir), ['state.json'])
    }
  })

  it('many parallel POSTs end with the largest updatedAt and no temp files', async () => {
    const stamps = [1010, 1500, 1200, 1999, 1001, 1700, 1300, 1800]
    const res = await Promise.all(stamps.map((updatedAt) => s.req('/api/state', post({ schemaVersion: 1, updatedAt }))))
    for (const r of res) assert.ok([200, 409].includes(r.status), `status ${r.status}`)
    assert.equal(res[stamps.indexOf(1999)].status, 200)
    assert.equal((await (await s.req('/api/state')).json()).updatedAt, 1999)
    assert.deepEqual(await readdir(s.dataDir), ['state.json'])
  })
})
