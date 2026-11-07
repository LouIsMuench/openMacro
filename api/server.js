// openMacro optional sync server — plain node:http, zero dependencies (Node >= 22).
//
//   GET    /api/health   → { ok: true }
//   GET    /api/state    → stored state JSON | 404 | 500 corrupt_state (POST replaces a corrupt file)
//   POST   /api/state    → store state (last-writer-wins on `updatedAt`; 409 + server copy if older; ?force=1 overrides)
//   OPTIONS *            → CORS preflight
//
// Env: PORT (8787), HOST (0.0.0.0), DATA_DIR (../data),
//      SYNC_TOKEN (Bearer token — required: without it /api/state answers 503 unless ALLOW_NO_TOKEN=1),
//      ALLOW_NO_TOKEN ("1" = serve /api/state without a token, e.g. for localhost-only testing),
//      CORS_ORIGIN (empty = same origin only; "*" or comma-separated origins to allow other sites),
//      MAX_BODY_MB (50).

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
  const fh = await open(tmp, 'w')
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

export function createServer({
  dataDir = process.env.DATA_DIR ?? resolve(HERE, '..', 'data'),
  syncToken = process.env.SYNC_TOKEN ?? '',
  allowNoToken = process.env.ALLOW_NO_TOKEN === '1',
  corsOrigin = process.env.CORS_ORIGIN ?? '',
  maxBodyBytes = Number(process.env.MAX_BODY_MB ?? 50) * 1024 * 1024,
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

    if (path !== '/api/state') throw new HttpError(404, 'not_found')

    if (syncToken) {
      const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')
      if (!m || !tokenMatches(m[1], syncToken)) throw new HttpError(401, 'unauthorized')
    } else if (!allowNoToken) {
      // A forgotten token must never leave the health data open to everyone on the network.
      throw new HttpError(503, 'sync_token_missing')
    }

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
        if (!force && current && current.updatedAt > incoming.updatedAt) {
          return send(res, 409, { error: 'conflict', state: current })
        }
        await atomicWrite(stateFile, JSON.stringify(incoming))
        send(res, 200, { ok: true, updatedAt: incoming.updatedAt })
      })
    }

    res.setHeader('Allow', 'GET, POST, OPTIONS')
    throw new HttpError(405, 'method_not_allowed')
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
    }
  })
  const shutdown = () => server.close(() => process.exit(0))
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}
