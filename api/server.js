// openMacro optional sync server — plain node:http, zero dependencies (Node >= 22).
//
//   GET    /api/health   → { ok: true }
//   GET    /api/state    → stored state JSON | 404 | 500 corrupt_state (POST replaces a corrupt file)
//   POST   /api/state    → store state (409 + server copy if it is older than the stored one, or if
//                            ?base=<updatedAt> names another state than the stored one; ?force=1 overrides)
//   POST   /api/ai/v1/chat/completions → optional AI route: forwards the body to ${AI_BASE_URL}/chat/completions
//                                         with the server's AI_API_KEY (same bearer token as /api/state; 503 without key)
//   GET    /api/ai/v1/models → model list from ${AI_BASE_URL}/models (same token and key rules)
//   OPTIONS *            → CORS preflight
//
// Env: PORT (8787), HOST (0.0.0.0), DATA_DIR (../data),
//      SYNC_TOKEN (Bearer token — required: without it /api/state answers 503 unless ALLOW_NO_TOKEN=1),
//      ALLOW_NO_TOKEN ("1" = serve /api/state without a token, e.g. for localhost-only testing; the AI routes still need SYNC_TOKEN),
//      CORS_ORIGIN (empty = same origin only; "*" or comma-separated origins to allow other sites),
//      MAX_BODY_MB (50),
//      AI_API_KEY (empty = AI route off), AI_BASE_URL (https://openrouter.ai/api/v1), AI_MODEL (empty = model from the app).

import { createServer as createHttpServer } from 'node:http'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { timingSafeEqual, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))

/** Write-temp-then-rename so a crash or power loss (Raspberry Pi!) never leaves a half-written state.json. */
export async function atomicWrite(file, data) {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  const fh = await open(tmp, 'w', 0o600)
  try {
    await fh.writeFile(data)
    await fh.sync()
  } finally {
    await fh.close()
  }
  try {
    await rename(tmp, file)
  } catch (err) {
    await rm(tmp, { force: true })
    throw err
  }
  // Make the rename itself durable. Opening a directory fails on Windows — the rename is still done there.
  try {
    const dir = await open(dirname(file), 'r')
    try {
      await dir.sync()
    } finally {
      await dir.close()
    }
  } catch {}
}

/** MAX_BODY_MB → bytes; missing, empty, non-numeric or ≤ 0 falls back to 50 MB (never "no limit", never "everything 413"). */
export function maxBodyBytesFrom(raw) {
  const mb = Number(raw)
  return (Number.isFinite(mb) && mb > 0 ? mb : 50) * 1024 * 1024
}

const CORRUPT = Symbol('corrupt')

const sha256 = (s) => createHash('sha256').update(s).digest()
const tokenMatches = (given, expected) => timingSafeEqual(sha256(given), sha256(expected))

class HttpError extends Error {
  constructor(status, code) {
    super(code)
    this.status = status
  }
}

function readBody(req, limit) {
  return new Promise((resolvePromise, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        reject(new HttpError(413, 'payload_too_large'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const AI_PATH = '/api/ai/v1/chat/completions'
const AI_MODELS_PATH = '/api/ai/v1/models'
const AI_PATHS = new Set([AI_PATH, AI_MODELS_PATH])
const AI_MAX_BODY = 10 * 1024 * 1024

export function createServer({
  dataDir = process.env.DATA_DIR ?? resolve(HERE, '..', 'data'),
  syncToken = process.env.SYNC_TOKEN ?? '',
  allowNoToken = process.env.ALLOW_NO_TOKEN === '1',
  corsOrigin = process.env.CORS_ORIGIN ?? '',
  maxBodyBytes = maxBodyBytesFrom(process.env.MAX_BODY_MB),
  aiApiKey = process.env.AI_API_KEY ?? '',
  aiBaseUrl = process.env.AI_BASE_URL || 'https://openrouter.ai/api/v1',
  aiModel = process.env.AI_MODEL ?? '',
  aiTimeoutMs = 60_000,
} = {}) {
  const stateFile = join(dataDir, 'state.json')
  const allowed = corsOrigin.split(',').map((o) => o.trim()).filter(Boolean)
  // Serialize writes so concurrent POSTs cannot interleave read-compare-write.
  let queue = Promise.resolve()
  const exclusive = (fn) => (queue = queue.then(fn, fn))

  async function readState() {
    try {
      return await readFile(stateFile, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') return null
      throw err
    }
  }

  /** Parsed state, or CORRUPT when the file is not a JSON object (e.g. truncated by a full disk). */
  function parseStored(stored) {
    try {
      const v = JSON.parse(stored)
      return v && typeof v === 'object' && !Array.isArray(v) ? v : CORRUPT
    } catch {
      return CORRUPT
    }
  }

  function cors(req, res) {
    const origin = req.headers.origin
    if (allowed.includes('*')) res.setHeader('Access-Control-Allow-Origin', '*')
    else if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Max-Age', '86400')
  }

  function send(res, status, body) {
    const json = typeof body === 'string' ? body : JSON.stringify(body)
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(json)
  }

  async function handle(req, res) {
    cors(req, res)
    const url = new URL(req.url ?? '/', 'http://localhost')
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }
    if (path === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true })

    if (path !== '/api/state' && !AI_PATHS.has(path)) throw new HttpError(404, 'not_found')

    // ALLOW_NO_TOKEN opens only /api/state — the AI routes spend the server's key and always need a token.
    if (AI_PATHS.has(path) && !syncToken) throw new HttpError(503, 'sync_token_missing')

    if (syncToken) {
      const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')
      if (!m || !tokenMatches(m[1], syncToken)) throw new HttpError(401, 'unauthorized')
    } else if (!allowNoToken) {
      // A forgotten token must never leave the health data open to everyone on the network.
      throw new HttpError(503, 'sync_token_missing')
    }

    if (path === AI_PATH) return forwardAi(req, res)
    if (path === AI_MODELS_PATH) return forwardAiModels(req, res)

    if (req.method === 'GET') {
      const stored = await readState()
      if (stored == null) return send(res, 404, { error: 'not_found' })
      if (parseStored(stored) === CORRUPT) return send(res, 500, { error: 'corrupt_state' })
      return send(res, 200, stored)
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      const raw = await readBody(req, maxBodyBytes)
      let incoming
      try {
        incoming = JSON.parse(raw)
      } catch {
        throw new HttpError(400, 'invalid_json')
      }
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) || typeof incoming.updatedAt !== 'number') {
        throw new HttpError(400, 'invalid_state')
      }
      const force = url.searchParams.get('force') === '1'
      // The state the client last saw. Without it (older apps) only `updatedAt` decides.
      const base = url.searchParams.get('base')
      return exclusive(async () => {
        const stored = await readState()
        let current = stored ? parseStored(stored) : null
        if (current === CORRUPT) {
          // A damaged file must not block every future upload: keep it for inspection, accept the new state.
          const aside = `${stateFile}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`
          await rename(stateFile, aside)
          console.error(`state.json was not valid JSON — moved to ${aside}`)
          current = null
        }
        const unseen = base != null && current != null && current.updatedAt !== Number(base)
        if (!force && current && (unseen || current.updatedAt > incoming.updatedAt)) {
          return send(res, 409, { error: 'conflict', state: current })
        }
        await atomicWrite(stateFile, JSON.stringify(incoming))
        send(res, 200, { ok: true, updatedAt: incoming.updatedAt })
      })
    }

    res.setHeader('Allow', 'GET, POST, OPTIONS')
    throw new HttpError(405, 'method_not_allowed')
  }

  /** Model list for the settings page (GET only); the key stays on this server. */
  async function forwardAiModels(req, res) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET, OPTIONS')
      throw new HttpError(405, 'method_not_allowed')
    }
    if (!aiApiKey) throw new HttpError(503, 'ai_key_missing')
    return proxyAi(res, 'models', { headers: { Authorization: `Bearer ${aiApiKey}` } })
  }

  /**
   * Optional AI route: the key stays on this server. The body goes unchanged to the provider (the app picks the model per feature; `model` is
   * replaced only when AI_MODEL is set, which then wins for every feature); status, content type and body come back unchanged. Nothing is logged.
   */
  async function forwardAi(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS')
      throw new HttpError(405, 'method_not_allowed')
    }
    if (!aiApiKey) throw new HttpError(503, 'ai_key_missing')
    let body = await readBody(req, AI_MAX_BODY)
    if (aiModel) {
      let parsed
      try {
        parsed = JSON.parse(body)
      } catch {
        throw new HttpError(400, 'invalid_json')
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, 'invalid_json')
      body = JSON.stringify({ ...parsed, model: aiModel })
    }
    return proxyAi(res, 'chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aiApiKey}`, 'Content-Type': 'application/json', 'X-Title': 'openMacro' },
      body,
    })
  }

  /** Calls the provider and passes status, content type and body back unchanged; no answer → 502, timeout → 504. */
  async function proxyAi(res, endpoint, init) {
    let upstream
    try {
      upstream = await fetch(`${aiBaseUrl.replace(/\/+$/, '')}/${endpoint}`, { ...init, signal: AbortSignal.timeout(aiTimeoutMs) })
    } catch (err) {
      const timeout = err?.name === 'TimeoutError'
      throw new HttpError(timeout ? 504 : 502, timeout ? 'ai_timeout' : 'ai_unreachable')
    }
    const text = await upstream.text()
    res.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' })
    res.end(text)
  }

  return createHttpServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err instanceof HttpError ? err.status : 500
      if (status === 500) console.error(err)
      if (!res.headersSent) send(res, status, { error: err instanceof HttpError ? err.message : 'internal_error' })
      else res.end()
    })
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787)
  const host = process.env.HOST ?? '0.0.0.0'
  const server = createServer()
  server.listen(port, host, () => {
    const token = Boolean(process.env.SYNC_TOKEN)
    const noAuth = process.env.ALLOW_NO_TOKEN === '1'
    console.log(`openMacro sync API on http://${host}:${port}/api (auth: ${token ? 'bearer token' : noAuth ? 'NONE' : 'not configured'})`)
    if (!token && !noAuth) {
      console.warn('WARNING: SYNC_TOKEN is not set — /api/state answers 503 until you set one (ALLOW_NO_TOKEN=1 only for local testing).')
    } else if (!token) {
      console.warn('WARNING: ALLOW_NO_TOKEN=1 — anyone who can reach this server can read and overwrite all data.')
    } else if (process.env.SYNC_TOKEN.length < 16) {
      console.warn('WARNING: SYNC_TOKEN is shorter than 16 characters — use a long random token (e.g. openssl rand -hex 32).')
    }
  })
  const shutdown = () => server.close(() => process.exit(0))
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}
