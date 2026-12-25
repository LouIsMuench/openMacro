import { get, set } from 'idb-keyval'
import { createSyncer, isServerMode, type Syncer } from '../lib/api'
import type { AppData } from '../lib/appState'
import { packJson, unpackJson, type Packed } from '../lib/packJson'
import { runAutoBackup } from './autoBackup'
import { requestPersistentStorage } from './storage'
import { DEV_SEED_URL, selectData, useStore, whenHydrated, type AppStore } from './useStore'
import { useUI } from './useUI'
import { t, tn } from '../i18n'

let activeSyncer: Syncer | null = null
export const SYNC_BASE_KEY = 'openmacro_sync_base'

/** Device-local copy of the last synced state (gzip, B1); failures (no IndexedDB) just mean "no base". */
const idbSyncBase = {
  async get(): Promise<AppData | null> {
    try {
      return await unpackJson(await get<Packed<AppData>>(SYNC_BASE_KEY))
    } catch {
      return null
    }
  },
  async set(d: AppData) {
    try {
      await set(SYNC_BASE_KEY, await packJson(d))
    } catch {
      /* ignore */
    }
  },
}

/** Manual "Sync now": reconcile with the server (adopt, push or merge per record). No-op in local mode. */
export const syncNow = () => activeSyncer?.pullOnBoot() ?? Promise.resolve()

/** True when the dev server serves a JSON /local_seed.json (Vite returns 404 for missing public files). */
export async function probeDevSeed(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(DEV_SEED_URL, { method: 'HEAD', cache: 'no-store' })
    return res.ok && (res.headers.get('content-type') ?? '').includes('json')
  } catch {
    return false
  }
}

export interface BootOptions {
  store?: AppStore
  ui?: typeof useUI
  fetchImpl?: typeof fetch
  isDev?: boolean
  /** Where the last synced state is kept (default: its own IndexedDB key). */
  syncBase?: { get(): Promise<AppData | null>; set(d: AppData): Promise<void> }
}

/**
 * App start: request persistent storage, wait for IndexedDB hydration, detect the dev seed,
 * and — only in server mode — reconcile with and debounce-push to the sync API.
 */
export async function bootApp({
  store = useStore,
  ui = useUI,
  fetchImpl = (...a) => fetch(...a),
  isDev = import.meta.env.DEV,
  syncBase = idbSyncBase,
}: BootOptions = {}): Promise<{ syncer: Syncer; dispose(): void }> {
  void requestPersistentStorage().then((storagePersisted) => ui.getState().set({ storagePersisted }))

  await whenHydrated(store)
  ui.getState().set({ hydrated: true })
  const isBlocked = () => store.getState().storageBlocked != null

  // Dev only: offered on the onboarding screen and in Settings (to load your history on any origin).
  if (isDev && !isBlocked()) {
    ui.getState().set({ devSeedAvailable: await probeDevSeed(fetchImpl) })
  }

  const syncer = createSyncer({
    getConfig: () => store.getState().settings,
    getData: () => selectData(store.getState()),
    applyRemote: (data) => store.getState().applyRemote(data),
    // Last synced state for the three-way merge (device-local IndexedDB key, never synced itself).
    getBase: syncBase.get,
    setBase: syncBase.set,
    isBlocked,
    onStatus: (s) => {
      ui.getState().setSync(s)
      // Merged with another device: say so, and say when both had changed the same items.
      if (s.state === 'synced' && s.merged) {
        ui.getState().showToast(
          s.conflicts
            ? `${t('Synced with another device')} · ${tn(s.conflicts, '{n} item was changed on both, the newer version was kept', '{n} items were changed on both, the newer version was kept')}`
            : t('Synced changes from another device'),
        )
      }
    },
    fetchImpl,
  })
  // Stored data that cannot be used (App shows the blocking screen): no sync, no automatic backup, no listeners.
  if (isBlocked()) return { syncer, dispose: () => syncer.dispose() }
  activeSyncer = syncer
  await syncer.pullOnBoot()

  const unsubscribe = store.subscribe((s, prev) => {
    const accessChanged = (['syncMode', 'serverUrl', 'syncToken'] as const).some((k) => s.settings[k] !== prev.settings[k])
    if (accessChanged) void syncer.pullOnBoot()
    else if (s.updatedAt !== prev.updatedAt) syncer.schedule()
  })

  // Don't lose a pending debounced push when the tab is hidden or the network comes back.
  const flushNow = () => {
    if (isServerMode(store.getState().settings)) void syncer.flush()
  }
  // Weekly folder backup (desktop browsers that granted a folder): at start and when the app is left.
  void runAutoBackup()
  const onVisibility = () => {
    if (document.visibilityState !== 'hidden') return
    flushNow()
    void runAutoBackup()
  }
  globalThis.addEventListener?.('online', flushNow)
  globalThis.document?.addEventListener('visibilitychange', onVisibility)

  return {
    syncer,
    dispose() {
      if (activeSyncer === syncer) activeSyncer = null
      unsubscribe()
      syncer.dispose()
      globalThis.removeEventListener?.('online', flushNow)
      globalThis.document?.removeEventListener('visibilitychange', onVisibility)
    },
  }
}
