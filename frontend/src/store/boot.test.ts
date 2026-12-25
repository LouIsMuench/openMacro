import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { StateStorage } from 'zustand/middleware'
import { runAutoBackup } from './autoBackup'
import { bootApp, probeDevSeed } from './boot'
import { STORAGE_KEY } from './storage'
import { createAppStore, whenHydrated } from './useStore'
import { useUI } from './useUI'

vi.mock('./autoBackup', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./autoBackup')>()
  return { ...orig, runAutoBackup: vi.fn(orig.runAutoBackup) }
})

const memoryStorage = (initial: Record<string, string> = {}): StateStorage => {
  const m = new Map<string, string>(Object.entries(initial))
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

const onboarding = {
  sex: 'female' as const,
  ageYears: 35,
  heightCm: 170,
  weightKg: 68,
  activity: 'light' as const,
  goalRatePctPerWeek: 0,
  date: '2026-11-04',
}

describe('bootApp in local mode (default)', () => {
  it('never calls the network — not on boot, not after changes', async () => {
    vi.useFakeTimers()
    const f = vi.fn<typeof fetch>()
    const store = createAppStore(memoryStorage())
    const app = await bootApp({ store, fetchImpl: f, isDev: false })
    store.getState().completeOnboarding(onboarding)
    for (let i = 0; i < 5; i++) store.getState().logDay('2026-11-05', { steps: 8000 + i })
    await vi.runAllTimersAsync()
    expect(f).not.toHaveBeenCalled()
    expect(useUI.getState()).toMatchObject({ hydrated: true, sync: { state: 'local' } })
    app.dispose()
    vi.useRealTimers()
  })

  it('probes /local_seed.json only in dev', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { headers: { 'Content-Type': 'application/json' } }))
    const app = await bootApp({ store: createAppStore(memoryStorage()), fetchImpl: f, isDev: true })
    expect(f).toHaveBeenCalledWith('/local_seed.json', expect.objectContaining({ method: 'HEAD' }))
    expect(useUI.getState().devSeedAvailable).toBe(true)
    app.dispose()

    const g = vi.fn<typeof fetch>()
    const app2 = await bootApp({ store: createAppStore(memoryStorage()), fetchImpl: g, isDev: false })
    expect(g).not.toHaveBeenCalled()
    app2.dispose()
  })

  // A blocked store (stored data from a newer app, or a broken state that could not be kept aside) shows the
  // blocking screen: no sync, no dev-seed probe, no automatic backup — even with server mode in memory.
  it('a blocked store starts nothing: no sync, no seed probe, no automatic backup', async () => {
    vi.useFakeTimers()
    vi.mocked(runAutoBackup).mockClear()
    const newer = JSON.stringify({ version: 999, state: { schemaVersion: 999, updatedAt: 1, days: {} } })
    const store = createAppStore(memoryStorage({ [STORAGE_KEY]: newer }))
    await whenHydrated(store)
    expect(store.getState().storageBlocked).toBe('newer-version')
    store.setState({ settings: { ...store.getState().settings, syncMode: 'server', serverUrl: 'http://pi/api' } })
    const f = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'))
    const syncBase = { get: vi.fn(async () => null), set: vi.fn(async () => {}) }
    const app = await bootApp({ store, fetchImpl: f, isDev: true, syncBase })
    expect(useUI.getState().hydrated).toBe(true)
    store.getState().logDay('2026-11-05', { steps: 9000 })
    await app.syncer.flush()
    await vi.runAllTimersAsync()
    expect(f).not.toHaveBeenCalled()
    expect(syncBase.set).not.toHaveBeenCalled()
    expect(runAutoBackup).not.toHaveBeenCalled()
    app.dispose()
    vi.useRealTimers()
  })

  it('probeDevSeed rejects HTML fallbacks and network errors', async () => {
    expect(await probeDevSeed(vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>', { headers: { 'Content-Type': 'text/html' } })))).toBe(false)
    expect(await probeDevSeed(vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')))).toBe(false)
  })
})

const SERVER_JS = fileURLToPath(new URL('../../../api/server.js', import.meta.url))

describe.skipIf(!existsSync(SERVER_JS))('server mode end-to-end against api/server.js', () => {
  let base = ''
  let dataDir = ''
  let close = () => {}

  beforeAll(async () => {
    const { createServer } = await import('../../../api/server.js')
    dataDir = mkdtempSync(join(tmpdir(), 'openmacro-e2e-'))
    const server = createServer({ dataDir, syncToken: 'pi-token', corsOrigin: '*' })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
    close = () => server.close()
  })
  afterAll(() => {
    close()
    rmSync(dataDir, { recursive: true, force: true })
  })

  it('device A pushes (debounced), device B pulls on boot, B’s edit flows back to A', async () => {
    const sync = { syncMode: 'server' as const, serverUrl: base, syncToken: 'pi-token' }

    const a = createAppStore(memoryStorage())
    await whenHydrated(a)
    a.getState().updateSettings(sync)
    const appA = await bootApp({ store: a, isDev: false })
    a.getState().completeOnboarding(onboarding)
    a.getState().logDay('2026-11-05', { scaleWeight: 67.6 })
    await appA.syncer.flush()

    const b = createAppStore(memoryStorage())
    await whenHydrated(b)
    b.getState().updateSettings(sync)
    const appB = await bootApp({ store: b, isDev: false })
    expect(b.getState()).toMatchObject({ initialized: true, source: 'onboarding' })
    expect(b.getState().days['2026-11-05'].scaleWeight).toBe(67.6)
    expect(b.getState().settings.syncToken).toBe('pi-token') // device settings untouched by the pull

    await new Promise((r) => setTimeout(r, 5)) // distinct updatedAt
    b.getState().logDay('2026-11-06', { scaleWeight: 67.4 })
    await appB.syncer.flush()

    await appA.syncer.pullOnBoot()
    expect(a.getState().days['2026-11-06']?.scaleWeight).toBe(67.4)

    appA.dispose()
    appB.dispose()
  })

  it('two devices edit in parallel: the three-way merge keeps both sides', async () => {
    const sync = { syncMode: 'server' as const, serverUrl: base, syncToken: 'pi-token' }
    const memBase = () => {
      let v: import('../lib/appState').AppData | null = null
      return {
        get: async () => v,
        set: async (d: import('../lib/appState').AppData) => {
          v = d
        },
      }
    }
    const device = async () => {
      const store = createAppStore(memoryStorage())
      await whenHydrated(store)
      store.getState().updateSettings(sync)
      return { store, app: await bootApp({ store, isDev: false, syncBase: memBase() }) }
    }
    const a = await device()
    a.store.getState().completeOnboarding({ ...onboarding, date: '2026-12-01' })
    await a.app.syncer.flush()
    const b = await device() // adopts A's state
    expect(b.store.getState().days['2026-12-01']).toBeDefined()

    // Offline on both: A logs a weigh-in, B logs another day; then both sync.
    a.store.getState().logDay('2026-12-02', { scaleWeight: 66.1 })
    await new Promise((r) => setTimeout(r, 5))
    b.store.getState().logDay('2026-12-03', { scaleWeight: 65.9 })
    await b.app.syncer.flush()
    await a.app.syncer.flush() // server is newer → 409 → merge → push
    await b.app.syncer.pullOnBoot()

    for (const s of [a.store.getState(), b.store.getState()]) {
      expect(s.days['2026-12-02']?.scaleWeight).toBe(66.1)
      expect(s.days['2026-12-03']?.scaleWeight).toBe(65.9)
    }
    a.app.dispose()
    b.app.dispose()
  })

  it('a device that has not seen the other one’s push merges instead of overwriting it', async () => {
    const memBase = () => {
      let v: import('../lib/appState').AppData | null = null
      return {
        get: async () => v,
        set: async (d: import('../lib/appState').AppData) => {
          v = d
        },
      }
    }
    const device = async () => {
      const store = createAppStore(memoryStorage())
      await whenHydrated(store)
      store.getState().updateSettings({ syncMode: 'server', serverUrl: base, syncToken: 'pi-token' })
      return { store, app: await bootApp({ store, isDev: false, syncBase: memBase() }) }
    }
    const a = await device()
    if (!a.store.getState().initialized) a.store.getState().completeOnboarding({ ...onboarding, date: '2026-12-01' })
    await a.app.syncer.flush()
    const b = await device()

    // Both open and in sync. B logs and uploads; A, still on the older state, logs later: its state is the newer one.
    b.store.getState().logDay('2026-12-05', { scaleWeight: 65.1 })
    await b.app.syncer.flush()
    await new Promise((r) => setTimeout(r, 5))
    a.store.getState().logDay('2026-12-06', { scaleWeight: 65.2 })
    await a.app.syncer.flush()
    await b.app.syncer.pullOnBoot()

    for (const s of [a.store.getState(), b.store.getState()]) {
      expect(s.days['2026-12-05']?.scaleWeight).toBe(65.1)
      expect(s.days['2026-12-06']?.scaleWeight).toBe(65.2)
    }
    a.app.dispose()
    b.app.dispose()
  })

  it('reports an auth error with a wrong token', async () => {
    const c = createAppStore(memoryStorage())
    await whenHydrated(c)
    c.getState().updateSettings({ syncMode: 'server', serverUrl: base, syncToken: 'wrong' })
    const app = await bootApp({ store: c, isDev: false })
    expect(useUI.getState().sync).toMatchObject({ state: 'error', error: expect.stringContaining('401') })
    // The right token syncs at once, without a restart or "Sync now".
    c.getState().updateSettings({ syncToken: 'pi-token' })
    await vi.waitFor(() => expect(useUI.getState().sync.state).toBe('synced'))
    app.dispose()
  })
})
