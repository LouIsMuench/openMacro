import { clampUpdatedAt, toPortable, type AppData, type Settings } from './appState'
import { migrateAppData, SchemaError } from './migrations'
import { mergeStates } from './syncMerge'
import { t } from '../i18n'

/**
 * Dual-mode persistence.
 *
 * - `syncMode: "local"` (default): this module never touches the network. Every exported function
 *   returns early before calling `fetch`, so a static GitHub Pages / Vercel deployment makes zero /api calls.
 * - `syncMode: "server"`: state is pulled on boot and debounce-pushed to `{serverUrl}/state`
 *   (GET/POST, optional `Authorization: Bearer <syncToken>`). When both sides changed since the last sync, they are
 *   merged per record (lib/syncMerge; the newer side wins only where both changed the same record).
 */

export type SyncConfig = Pick<Settings, 'syncMode' | 'serverUrl' | 'syncToken'>

export type SyncStatus =
  | { state: 'local' }
  | { state: 'idle' | 'syncing'; lastSyncedAt?: number }
  /** `conflicts`: records both devices had changed in the last merge (the newer one was kept). */
  | { state: 'synced'; lastSyncedAt: number; merged?: boolean; conflicts?: number }
  | { state: 'error'; error: string; lastSyncedAt?: number }

export class SyncError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'SyncError'
  }
}

export const isServerMode = (c: SyncConfig) => c.syncMode === 'server' && c.serverUrl.trim() !== ''

/** Plain http:// to anything but this device sends the token and all data unencrypted. */
export function isInsecureSyncUrl(url: string): boolean {
  const u = url.trim()
  if (!/^http:\/\//i.test(u)) return false
  const host = u
    .replace(/^http:\/\//i, '')
    .split(/[/:?#]/)[0]
    .toLowerCase()
  return !['localhost', '127.0.0.1', '[::1]'].includes(host) && !host.endsWith('.localhost')
}

export function stateEndpoint(c: SyncConfig): string {
  return `${c.serverUrl.trim().replace(/\/+$/, '')}/state`
}

function headers(c: SyncConfig, json = false): HeadersInit {
  const h: Record<string, string> = { Accept: 'application/json' }
  if (json) h['Content-Type'] = 'application/json'
  if (c.syncToken) h.Authorization = `Bearer ${c.syncToken}`
  return h
}

/** The sync server answers 503 for /state while no SYNC_TOKEN is configured on it. */
const NO_SERVER_TOKEN = 'The server has no sync token set (SYNC_TOKEN). Set one on the server and enter it here.'

function httpError(op: string, status: number): SyncError {
  return new SyncError(status === 503 ? t(NO_SERVER_TOKEN) : `${op} /state failed: ${status}`, status)
}

/** GET {serverUrl}/state. `null` when the server has no state yet — or when in local mode (no request made). */
export async function fetchRemoteState(c: SyncConfig, fetchImpl: typeof fetch = fetch): Promise<AppData | null> {
  if (!isServerMode(c)) return null
  const res = await fetchImpl(stateEndpoint(c), { method: 'GET', headers: headers(c), cache: 'no-store' })
  if (res.status === 404) return null
  if (!res.ok) throw httpError('GET', res.status)
  return parseRemote(await res.json())
}

/**
 * Server states whose `updatedAt` lay too far in the future and was clamped. The server keeps answering 409
 * to every normal push while it holds such a value, so the syncer heals it: it pushes the adopted or merged
 * state, and only when the 409 copy is still such a state it overwrites it (force) — another device may
 * already have healed it, then the normal merge applies.
 */
const clampedRemotes = new WeakSet<AppData>()

/**
 * Server payloads are migrated like backups. Data from a newer app version stops the sync with a clear
 * message instead of being overwritten by this (older) client.
 */
function parseRemote(body: unknown): AppData {
  try {
    // A future `updatedAt` (wrong clock, bad value) would become serverUpdatedAt and stop every later push.
    const raw = migrateAppData(body)
    const data = clampUpdatedAt(raw)
    if (data !== raw) clampedRemotes.add(data)
    return data
  } catch (e) {
    if (e instanceof SchemaError && e.kind === 'too-new') throw new SyncError(e.message)
    throw new SyncError('Server returned an invalid state payload')
  }
}

export type PushResult = { status: 'ok' | 'skipped' } | { status: 'conflict'; remote: AppData }

/**
 * POST {serverUrl}/state. A 409 means the server holds data this device has not seen, which is returned for the caller
 * to merge. `base` is the `updatedAt` of the server state seen last: the server refuses the push when it holds another.
 */
export async function pushRemoteState(
  c: SyncConfig,
  data: AppData,
  { force = false, base }: { force?: boolean; base?: number } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<PushResult> {
  if (!isServerMode(c)) return { status: 'skipped' }
  const url = stateEndpoint(c) + (force ? '?force=1' : base != null ? `?base=${base}` : '')
  const res = await fetchImpl(url, { method: 'POST', headers: headers(c, true), body: JSON.stringify(toPortable(data)) })
  if (res.status === 409) {
    const body = (await res.json()) as { state?: unknown }
    if (!body.state) throw new SyncError('409 without a valid server state', 409)
    return { status: 'conflict', remote: parseRemote(body.state) }
  }
  if (!res.ok) throw httpError('POST', res.status)
  return { status: 'ok' }
}

export type HealthResult = { ok: true; hasState: boolean } | { ok: false; error: string }

/**
 * Explicit "Test connection" from Settings (only ever called on user action): checks reachability
 * via /health and the token via an authenticated GET /state.
 */
export async function checkServer(c: Pick<SyncConfig, 'serverUrl' | 'syncToken'>, fetchImpl: typeof fetch = fetch): Promise<HealthResult> {
  const cfg: SyncConfig = { ...c, syncMode: 'server' }
  const base = stateEndpoint(cfg).replace(/\/state$/, '')
  try {
    const health = await fetchImpl(`${base}/health`, { headers: { Accept: 'application/json' }, cache: 'no-store' })
    if (!health.ok) return { ok: false, error: t('Server unreachable (HTTP {n})', { n: health.status }) }
    const res = await fetchImpl(stateEndpoint(cfg), { method: 'GET', headers: headers(cfg), cache: 'no-store' })
    if (res.status === 401) return { ok: false, error: t('Token rejected (401)') }
    if (res.status === 503) return { ok: false, error: t(NO_SERVER_TOKEN) }
    if (res.status === 404) return { ok: true, hasState: false }
    if (!res.ok) return { ok: false, error: `GET /state: HTTP ${res.status}` }
    return { ok: true, hasState: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export interface SyncerDeps {
  getConfig(): SyncConfig
  getData(): AppData
  /** Replace local data with the given state (server copy or merge result; keeps its `updatedAt`). */
  applyRemote(data: AppData): void
  /**
   * State both sides had at the last successful sync (device-local). Enables the three-way merge;
   * without it the first sync keeps everything from both sides.
   */
  getBase?(): Promise<AppData | null> | AppData | null
  setBase?(data: AppData): Promise<void> | void
  /** True while the stored state is blocked (unreadable or from a newer app): then nothing is pulled, pushed or saved. */
  isBlocked?(): boolean
  onStatus?(status: SyncStatus): void
  fetchImpl?: typeof fetch
  debounceMs?: number
}

export interface Syncer {
  /** Reconcile with the server: adopt, push, or merge both sides per record. No-op in local mode. */
  pullOnBoot(): Promise<void>
  /** Debounced push after a local change. No-op in local mode. */
  schedule(): void
  /** Push now if there are unsynced local changes. */
  flush(): Promise<void>
  dispose(): void
}

export function createSyncer({
  getConfig,
  getData,
  applyRemote,
  onStatus,
  fetchImpl = (...a) => fetch(...a),
  debounceMs = 1500,
  getBase,
  setBase,
  isBlocked = () => false,
}: SyncerDeps): Syncer {
  let timer: ReturnType<typeof setTimeout> | undefined
  /** `updatedAt` of the newest state known to be on the server. */
  let serverUpdatedAt = -1
  let lastSyncedAt: number | undefined
  let inflight: Promise<void> | null = null
  let memoryBase: AppData | null = null
  const loadBase = async () => (getBase ? await getBase() : memoryBase)
  const saveBase = async (d: AppData) => {
    if (isBlocked()) return
    const portable = toPortable(d)
    if (setBase) await setBase(portable)
    else memoryBase = portable
  }

  const report = (s: SyncStatus) => onStatus?.(s)
  const fail = (e: unknown) => report({ state: 'error', error: e instanceof Error ? e.message : String(e), lastSyncedAt })
  /** Result of the last merge, reported once with the next "synced". */
  let lastMerge: { conflicts: number } | null = null
  const synced = () => {
    lastSyncedAt = Date.now()
    report({ state: 'synced', lastSyncedAt, ...(lastMerge ? { merged: true, conflicts: lastMerge.conflicts } : {}) })
    lastMerge = null
  }

  /** Last state sent without an answer. If the server turns out to hold it, it is our own copy, nothing to merge. */
  let unanswered: AppData | null = null

  /** The server holds a far-future `updatedAt` (see clampedRemotes): push even when not newer than it. */
  let healServer = false

  async function adopt(remote: AppData) {
    if (clampedRemotes.has(remote)) healServer = true
    serverUpdatedAt = remote.updatedAt
    applyRemote(remote)
    await saveBase(remote)
  }

  /** Both sides changed since the last sync: merge per record, apply locally; the next push uploads it. */
  async function merge(remote: AppData) {
    if (unanswered?.updatedAt === remote.updatedAt) {
      serverUpdatedAt = remote.updatedAt
      return saveBase(unanswered)
    }
    if (clampedRemotes.has(remote)) healServer = true
    const { data, conflicts } = mergeStates(await loadBase(), getData(), remote)
    serverUpdatedAt = remote.updatedAt
    lastMerge = { conflicts: (lastMerge?.conflicts ?? 0) + conflicts }
    applyRemote(data)
  }

  async function doFlush(): Promise<void> {
    if (isBlocked()) return
    const cfg = getConfig()
    if (!isServerMode(cfg)) return report({ state: 'local' })
    report({ state: 'syncing', lastSyncedAt })
    try {
      // The last 409 answer of this run was still a far-future state: overwrite it (force). Local to one run,
      // so a force push always directly follows the merge of that 409 copy (never after a failed push).
      let forceNext = false
      // Another device may push in between: merge and retry a few times.
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = getData()
        if (!data.initialized || (!healServer && data.updatedAt <= serverUpdatedAt)) break
        // Nothing seen since the start (e.g. offline then): the last synced state is what this device knows.
        const seen = serverUpdatedAt >= 0 ? serverUpdatedAt : (await loadBase())?.updatedAt
        const r = await pushRemoteState(cfg, data, { force: forceNext, base: seen ?? -1 }, fetchImpl).catch((e) => {
          unanswered = data
          throw e
        })
        if (r.status !== 'conflict') {
          healServer = false
          unanswered = null
          serverUpdatedAt = data.updatedAt
          await saveBase(data)
          break
        }
        await merge(r.remote)
        forceNext = clampedRemotes.has(r.remote)
      }
      synced()
    } catch (e) {
      fail(e)
    }
  }

  const flush = async () => {
    clearTimeout(timer)
    timer = undefined
    // Serialize pushes; a change made during an in-flight push is picked up by the follow-up flush.
    while (inflight) await inflight
    inflight = doFlush().finally(() => (inflight = null))
    return inflight
  }

  return {
    async pullOnBoot() {
      // An uninitialized blocked store would otherwise adopt the server state (and look like a working app).
      if (isBlocked()) return
      const cfg = getConfig()
      if (!isServerMode(cfg)) return report({ state: 'local' })
      report({ state: 'syncing', lastSyncedAt })
      try {
        const remote = await fetchRemoteState(cfg, fetchImpl)
        const local = getData()
        const base = await loadBase()
        if (!remote) {
          serverUpdatedAt = -1
          if (local.initialized) await flush()
          else synced()
          return
        }
        if (!local.initialized) {
          await adopt(remote)
          return healServer ? flush() : synced()
        }
        const remoteChanged = !base || remote.updatedAt !== base.updatedAt
        const localChanged = !base || local.updatedAt !== base.updatedAt
        if (!remoteChanged) {
          serverUpdatedAt = remote.updatedAt
          if (localChanged) await flush()
          else synced()
        } else if (!localChanged) {
          await adopt(remote)
          if (healServer) await flush()
          else synced()
        } else {
          await merge(remote)
          await flush()
        }
      } catch (e) {
        fail(e)
      }
    },
    schedule() {
      if (isBlocked() || !isServerMode(getConfig())) return
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), debounceMs)
    },
    flush,
    dispose() {
      clearTimeout(timer)
    },
  }
}
