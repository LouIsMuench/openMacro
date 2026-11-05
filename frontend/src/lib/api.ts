import { toPortable, type AppData, type Settings } from './appState'
import { migrateAppData, SchemaError } from './migrations'

/**
 * Dual-mode persistence.
 *
 * - `syncMode: "local"` (default): this module never touches the network. Every exported function
 *   returns early before calling `fetch`, so a static GitHub Pages / Vercel deployment makes zero /api calls.
 * - `syncMode: "server"`: state is pulled on boot and debounce-pushed to `{serverUrl}/state`
 *   (GET/POST, optional `Authorization: Bearer <syncToken>`). Conflicts resolve last-writer-wins on `updatedAt`.
 */

export type SyncConfig = Pick<Settings, 'syncMode' | 'serverUrl' | 'syncToken'>

export type SyncStatus =
  | { state: 'local' }
  | { state: 'idle' | 'syncing'; lastSyncedAt?: number }
  | { state: 'synced'; lastSyncedAt: number }
  | { state: 'error'; error: string; lastSyncedAt?: number }

export class SyncError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'SyncError'
  }
}

export const isServerMode = (c: SyncConfig) => c.syncMode === 'server' && c.serverUrl.trim() !== ''

export function stateEndpoint(c: SyncConfig): string {
  return `${c.serverUrl.trim().replace(/\/+$/, '')}/state`
}

function headers(c: SyncConfig, json = false): HeadersInit {
  const h: Record<string, string> = { Accept: 'application/json' }
  if (json) h['Content-Type'] = 'application/json'
  if (c.syncToken) h.Authorization = `Bearer ${c.syncToken}`
  return h
}

/** GET {serverUrl}/state. `null` when the server has no state yet — or when in local mode (no request made). */
export async function fetchRemoteState(c: SyncConfig, fetchImpl: typeof fetch = fetch): Promise<AppData | null> {
  if (!isServerMode(c)) return null
  const res = await fetchImpl(stateEndpoint(c), { method: 'GET', headers: headers(c), cache: 'no-store' })
  if (res.status === 404) return null
  if (!res.ok) throw new SyncError(`GET /state failed: ${res.status}`, res.status)
  return parseRemote(await res.json())
}

/**
 * Server payloads are migrated like backups. Data from a newer app version stops the sync with a clear
 * message instead of being overwritten by this (older) client.
 */
function parseRemote(body: unknown): AppData {
  try {
    return migrateAppData(body)
  } catch (e) {
    if (e instanceof SchemaError && e.kind === 'too-new') throw new SyncError(e.message)
    throw new SyncError('Server returned an invalid state payload')
  }
}

export type PushResult = { status: 'ok' | 'skipped' } | { status: 'conflict'; remote: AppData }

/** POST {serverUrl}/state. A 409 means the server holds newer data, which is returned for the caller to apply. */
export async function pushRemoteState(
  c: SyncConfig,
  data: AppData,
  { force = false }: { force?: boolean } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<PushResult> {
  if (!isServerMode(c)) return { status: 'skipped' }
  const url = stateEndpoint(c) + (force ? '?force=1' : '')
  const res = await fetchImpl(url, { method: 'POST', headers: headers(c, true), body: JSON.stringify(toPortable(data)) })
  if (res.status === 409) {
    const body = (await res.json()) as { state?: unknown }
    if (!body.state) throw new SyncError('409 without a valid server state', 409)
    return { status: 'conflict', remote: parseRemote(body.state) }
  }
  if (!res.ok) throw new SyncError(`POST /state failed: ${res.status}`, res.status)
  return { status: 'ok' }
}

export type HealthResult = { ok: true; hasState: boolean } | { ok: false; error: string }

/**
 * Explicit "Verbindung testen" from Settings (only ever called on user action): checks reachability
 * via /health and the token via an authenticated GET /state.
 */
export async function checkServer(c: Pick<SyncConfig, 'serverUrl' | 'syncToken'>, fetchImpl: typeof fetch = fetch): Promise<HealthResult> {
  const cfg: SyncConfig = { ...c, syncMode: 'server' }
  const base = stateEndpoint(cfg).replace(/\/state$/, '')
  try {
    const health = await fetchImpl(`${base}/health`, { headers: { Accept: 'application/json' }, cache: 'no-store' })
    if (!health.ok) return { ok: false, error: `Server unreachable (HTTP ${health.status})` }
    const res = await fetchImpl(stateEndpoint(cfg), { method: 'GET', headers: headers(cfg), cache: 'no-store' })
    if (res.status === 401) return { ok: false, error: 'Token rejected (401)' }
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
  /** Replace local data with the server copy (must keep its `updatedAt`). */
  applyRemote(data: AppData): void
  onStatus?(status: SyncStatus): void
  fetchImpl?: typeof fetch
  debounceMs?: number
}

export interface Syncer {
  /** Reconcile with the server: newer side wins. No-op in local mode. */
  pullOnBoot(): Promise<void>
  /** Debounced push after a local change. No-op in local mode. */
  schedule(): void
  /** Push now if there are unsynced local changes. */
  flush(): Promise<void>
  dispose(): void
}

export function createSyncer({ getConfig, getData, applyRemote, onStatus, fetchImpl = (...a) => fetch(...a), debounceMs = 1500 }: SyncerDeps): Syncer {
  let timer: ReturnType<typeof setTimeout> | undefined
  /** `updatedAt` of the newest state known to be on the server. */
  let serverUpdatedAt = -1
  let lastSyncedAt: number | undefined
  let inflight: Promise<void> | null = null

  const report = (s: SyncStatus) => onStatus?.(s)
  const fail = (e: unknown) => report({ state: 'error', error: e instanceof Error ? e.message : String(e), lastSyncedAt })
  const synced = () => {
    lastSyncedAt = Date.now()
    report({ state: 'synced', lastSyncedAt })
  }

  function adopt(remote: AppData) {
    serverUpdatedAt = remote.updatedAt
    applyRemote(remote)
  }

  async function doFlush(): Promise<void> {
    const cfg = getConfig()
    if (!isServerMode(cfg)) return report({ state: 'local' })
    const data = getData()
    if (!data.initialized || data.updatedAt <= serverUpdatedAt) return
    report({ state: 'syncing', lastSyncedAt })
    try {
      const r = await pushRemoteState(cfg, data, {}, fetchImpl)
      if (r.status === 'conflict') adopt(r.remote)
      else serverUpdatedAt = data.updatedAt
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
      const cfg = getConfig()
      if (!isServerMode(cfg)) return report({ state: 'local' })
      report({ state: 'syncing', lastSyncedAt })
      try {
        const remote = await fetchRemoteState(cfg, fetchImpl)
        const local = getData()
        if (remote && (remote.updatedAt > local.updatedAt || !local.initialized)) {
          adopt(remote)
          synced()
        } else {
          serverUpdatedAt = remote?.updatedAt ?? -1
          if (local.initialized && local.updatedAt > serverUpdatedAt) await flush()
          else synced()
        }
      } catch (e) {
        fail(e)
      }
    },
    schedule() {
      if (!isServerMode(getConfig())) return
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), debounceMs)
    },
    flush,
    dispose() {
      clearTimeout(timer)
    },
  }
}
