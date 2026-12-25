import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkServer, createSyncer, fetchRemoteState, isInsecureSyncUrl, pushRemoteState, stateEndpoint, type SyncConfig, type SyncStatus } from './api'
import { createEmptyData, initFromOnboarding, upsertDay, type AppData } from './appState'
import { addLogs, deleteLogs, quickAddEntry } from './foodLog'

const LOCAL: SyncConfig = { syncMode: 'local', serverUrl: '/api', syncToken: '' }
const SERVER: SyncConfig = { syncMode: 'server', serverUrl: 'http://pi:8787/api/', syncToken: 'tok' }

function data(updatedAt: number): AppData {
  return {
    ...initFromOnboarding(createEmptyData(), {
      sex: 'female',
      ageYears: 28,
      heightCm: 168,
      weightKg: 62,
      activity: 'light',
      goalRatePctPerWeek: 0,
      date: '2026-11-01',
    }),
    updatedAt,
  }
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/**
 * In-memory fake of api/server.js: GET answers 404 while empty; a POST older than the stored copy gets 409 with
 * that copy, and so does one whose `?base=` is not the stored `updatedAt`, unless `?force=1` overwrites it.
 */
function fakeServer(initial: AppData | null = null) {
  let stored = initial && (JSON.parse(JSON.stringify(initial)) as AppData)
  const posts: { force: boolean; status: number }[] = []
  const f = vi.fn<typeof fetch>(async (url, init) => {
    if (init?.method !== 'POST') return stored ? json(200, stored) : json(404, {})
    const force = String(url).endsWith('?force=1')
    const body = JSON.parse(String(init.body)) as AppData
    const base = new URL(String(url), 'http://x').searchParams.get('base')
    if (!force && stored && (stored.updatedAt > body.updatedAt || (base != null && Number(base) !== stored.updatedAt))) {
      posts.push({ force, status: 409 })
      return json(409, { error: 'conflict', state: stored })
    }
    stored = body
    posts.push({ force, status: 200 })
    return json(200, { ok: true })
  })
  return {
    f,
    posts,
    stored: () => stored,
    /** Another device stores a state. */
    put: (d: AppData) => {
      stored = JSON.parse(JSON.stringify(d)) as AppData
    },
  }
}

describe('local mode makes zero network calls', () => {
  it('fetch/push return early', async () => {
    const f = vi.fn<typeof fetch>()
    expect(await fetchRemoteState(LOCAL, f)).toBeNull()
    expect(await pushRemoteState(LOCAL, data(1), {}, f)).toEqual({ status: 'skipped' })
    expect(f).not.toHaveBeenCalled()
  })

  it('the syncer never fetches, even after many changes', async () => {
    vi.useFakeTimers()
    const f = vi.fn<typeof fetch>()
    const statuses: SyncStatus[] = []
    const s = createSyncer({ getConfig: () => LOCAL, getData: () => data(5), applyRemote: vi.fn(), onStatus: (x) => statuses.push(x), fetchImpl: f })
    await s.pullOnBoot()
    for (let i = 0; i < 10; i++) s.schedule()
    await vi.runAllTimersAsync()
    await s.flush()
    expect(f).not.toHaveBeenCalled()
    expect(statuses.every((x) => x.state === 'local')).toBe(true)
    vi.useRealTimers()
  })

  it('also treats server mode with an empty URL as local', async () => {
    const f = vi.fn<typeof fetch>()
    await fetchRemoteState({ ...SERVER, serverUrl: '  ' }, f)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('server mode HTTP calls', () => {
  it('GETs {serverUrl}/state with the bearer token', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(json(200, data(7)))
    const remote = await fetchRemoteState(SERVER, f)
    expect(remote?.updatedAt).toBe(7)
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('http://pi:8787/api/state')
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })

  it('maps 404 to null and other errors to SyncError', async () => {
    expect(await fetchRemoteState(SERVER, vi.fn<typeof fetch>().mockResolvedValue(json(404, {})))).toBeNull()
    await expect(fetchRemoteState(SERVER, vi.fn<typeof fetch>().mockResolvedValue(json(401, {})))).rejects.toThrow(/401/)
    await expect(fetchRemoteState(SERVER, vi.fn<typeof fetch>().mockResolvedValue(json(200, { nope: 1 })))).rejects.toThrow(/invalid/)
  })

  it('refuses server data from a newer app version (asks to update instead of overwriting it)', async () => {
    const newer = { schemaVersion: 999, updatedAt: 1, days: {} }
    await expect(fetchRemoteState(SERVER, vi.fn<typeof fetch>().mockResolvedValue(json(200, newer)))).rejects.toThrow(/newer version of openMacro/)
  })

  it('POSTs portable state (no sync token in the body) and handles 409', async () => {
    const local = data(10)
    local.settings = { ...local.settings, syncMode: 'server', syncToken: 'tok' }
    const f = vi.fn<typeof fetch>().mockResolvedValue(json(200, { ok: true }))
    expect(await pushRemoteState(SERVER, local, {}, f)).toEqual({ status: 'ok' })
    const [, init] = f.mock.calls[0]
    expect(init!.method).toBe('POST')
    expect(String(init!.body)).not.toContain('tok')

    const conflict = vi.fn<typeof fetch>().mockResolvedValue(json(409, { error: 'conflict', state: data(99) }))
    const r = await pushRemoteState(SERVER, local, {}, conflict)
    expect(r.status === 'conflict' && r.remote.updatedAt).toBe(99)
  })

  it('checkServer reports reachability and token problems', async () => {
    const ok = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(200, { ok: true }))
      .mockResolvedValueOnce(json(404, {}))
    expect(await checkServer(SERVER, ok)).toEqual({ ok: true, hasState: false })
    expect(ok.mock.calls[0][0]).toBe('http://pi:8787/api/health')
    const denied = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(200, { ok: true }))
      .mockResolvedValueOnce(json(401, {}))
    expect(await checkServer(SERVER, denied)).toEqual({ ok: false, error: 'Token rejected (401)' })
    const noServerToken = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(200, { ok: true }))
      .mockResolvedValueOnce(json(503, { error: 'sync_token_missing' }))
    expect(await checkServer(SERVER, noServerToken)).toEqual({ ok: false, error: expect.stringContaining('SYNC_TOKEN') })
    await expect(fetchRemoteState(SERVER, vi.fn<typeof fetch>().mockResolvedValue(json(503, {})))).rejects.toThrow(/SYNC_TOKEN/)
    expect(await checkServer(SERVER, vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')))).toEqual({
      ok: false,
      error: 'Failed to fetch',
    })
  })

  it('flags unencrypted sync addresses except on this device', () => {
    expect(isInsecureSyncUrl('http://192.168.1.20:8787/api')).toBe(true)
    expect(isInsecureSyncUrl('HTTP://pi.local/api')).toBe(true)
    expect(isInsecureSyncUrl('https://pi.tailnet.ts.net/api')).toBe(false)
    expect(isInsecureSyncUrl('/api')).toBe(false)
    expect(isInsecureSyncUrl('http://localhost:8787/api')).toBe(false)
    expect(isInsecureSyncUrl('http://127.0.0.1/api')).toBe(false)
  })

  it('normalizes trailing slashes in the endpoint', () => {
    expect(stateEndpoint({ ...SERVER, serverUrl: '/api//' })).toBe('/api/state')
  })
})

describe('syncer in server mode', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('debounces many changes into one push', async () => {
    const srv = fakeServer()
    let local = data(1)
    const s = createSyncer({ getConfig: () => SERVER, getData: () => local, applyRemote: vi.fn(), fetchImpl: srv.f, debounceMs: 1000 })
    for (let i = 2; i <= 6; i++) {
      local = { ...local, updatedAt: i }
      s.schedule()
      await vi.advanceTimersByTimeAsync(200)
    }
    expect(srv.posts.length).toBe(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(srv.posts.length).toBe(1)
    expect(srv.stored()?.updatedAt).toBe(6)
    await s.flush() // nothing new → no extra request
    expect(srv.posts.length).toBe(1)
  })

  // Second line of defence behind boot.ts: a blocked store (stored data unreadable or from a newer app) never syncs.
  it('while the stored state is blocked: no request, no push, no base written, nothing applied', async () => {
    const srv = fakeServer(data(50))
    const apply = vi.fn()
    const setBase = vi.fn()
    let blocked = true
    const s = createSyncer({ getConfig: () => SERVER, getData: () => data(10), applyRemote: apply, setBase, isBlocked: () => blocked, fetchImpl: srv.f })
    await s.pullOnBoot()
    s.schedule()
    await vi.advanceTimersByTimeAsync(5000)
    await s.flush()
    expect(srv.f).not.toHaveBeenCalled()
    expect(apply).not.toHaveBeenCalled()
    expect(setBase).not.toHaveBeenCalled()
    blocked = false // the same syncer works once nothing blocks it
    await s.flush()
    expect(srv.f).toHaveBeenCalled()
  })

  it('pullOnBoot adopts the server state when nothing changed locally since the last sync', async () => {
    const srv = fakeServer(data(50))
    const apply = vi.fn()
    const s = createSyncer({ getConfig: () => SERVER, getData: () => data(10), getBase: () => data(10), applyRemote: apply, fetchImpl: srv.f })
    await s.pullOnBoot()
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ updatedAt: 50 }))
    expect(srv.posts.length).toBe(0)
  })

  it('pullOnBoot pushes local changes when the server has nothing new (and when it is empty)', async () => {
    const srv = fakeServer(data(5))
    const s = createSyncer({ getConfig: () => SERVER, getData: () => data(10), getBase: () => data(5), applyRemote: vi.fn(), fetchImpl: srv.f })
    await s.pullOnBoot()
    expect(srv.stored()?.updatedAt).toBe(10)

    const empty = fakeServer()
    await createSyncer({ getConfig: () => SERVER, getData: () => data(3), applyRemote: vi.fn(), fetchImpl: empty.f }).pullOnBoot()
    expect(empty.stored()?.updatedAt).toBe(3)
  })

  it('both sides changed: merges per record, applies it locally and pushes the merge', async () => {
    vi.setSystemTime(1_000)
    const srv = fakeServer(data(50))
    let local = data(10)
    const s = createSyncer({
      getConfig: () => SERVER,
      getData: () => local,
      getBase: () => data(5),
      applyRemote: (d) => {
        local = d
      },
      fetchImpl: srv.f,
    })
    await s.pullOnBoot()
    expect(local.updatedAt).toBeGreaterThan(50)
    expect(srv.stored()?.updatedAt).toBe(local.updatedAt)
  })

  it('reports a merge and its conflicts once with "synced"', async () => {
    vi.setSystemTime(1_000)
    const srv = fakeServer(data(50))
    let local = data(10)
    const statuses: SyncStatus[] = []
    const s = createSyncer({
      getConfig: () => SERVER,
      getData: () => local,
      getBase: () => data(5),
      onStatus: (x) => statuses.push(x),
      applyRemote: (d) => {
        local = d
      },
      fetchImpl: srv.f,
    })
    await s.pullOnBoot()
    expect(statuses.at(-1)).toMatchObject({ state: 'synced', merged: true, conflicts: expect.any(Number) })
    local = { ...local, updatedAt: local.updatedAt + 10 }
    await s.flush()
    expect(statuses.at(-1)).not.toHaveProperty('merged')
  })

  it('a fresh device adopts server data even if its own clock is ahead', async () => {
    const srv = fakeServer(data(5))
    const apply = vi.fn()
    const fresh = { ...createEmptyData(), updatedAt: 999 }
    await createSyncer({ getConfig: () => SERVER, getData: () => fresh, applyRemote: apply, fetchImpl: srv.f }).pullOnBoot()
    expect(apply).toHaveBeenCalledOnce()
  })

  it('on a 409 conflict it merges with the server copy and pushes again', async () => {
    vi.setSystemTime(1_000)
    const srv = fakeServer(data(100))
    let local = data(20)
    const s = createSyncer({
      getConfig: () => SERVER,
      getData: () => local,
      applyRemote: (d) => {
        local = d
      },
      fetchImpl: srv.f,
    })
    await s.flush()
    expect(srv.posts.length).toBe(2)
    expect(srv.stored()?.updatedAt).toBe(local.updatedAt)
    expect(local.updatedAt).toBeGreaterThan(100)
  })

  it('a push whose answer got lost is recognised as our own: no merge, and a deletion since then stays', async () => {
    const srv = fakeServer()
    const day = '2026-11-02'
    let local = addLogs(data(10), [quickAddEntry({ calories: 100 }, day, '08:00', 'x')], 20)
    let lose = true
    const statuses: SyncStatus[] = []
    const s = createSyncer({
      getConfig: () => SERVER,
      getData: () => local,
      applyRemote: (d) => {
        local = d
      },
      onStatus: (x) => statuses.push(x),
      fetchImpl: async (...a) => {
        const r = await srv.f(...a)
        if (lose) throw new TypeError('Failed to fetch')
        return r
      },
    })
    await s.flush()
    expect(statuses.at(-1)?.state).toBe('error')
    lose = false
    local = deleteLogs(local, ['x'], 30)
    await s.flush()
    expect(srv.stored()?.foodLogs).toEqual([])
    expect(local.foodLogs).toEqual([])
    expect(statuses.at(-1)).not.toHaveProperty('merged')
  })

  it('reports errors and retries on the next flush', async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(json(200, { ok: true }))
    const statuses: SyncStatus[] = []
    const s = createSyncer({ getConfig: () => SERVER, getData: () => data(1), applyRemote: vi.fn(), onStatus: (x) => statuses.push(x), fetchImpl: f })
    await s.flush()
    expect(statuses.at(-1)).toMatchObject({ state: 'error', error: 'Failed to fetch' })
    await s.flush()
    expect(statuses.at(-1)?.state).toBe('synced')
    expect(f).toHaveBeenCalledTimes(2)
  })
})

describe('a future remote updatedAt', () => {
  const T0 = Date.UTC(2026, 10, 15, 12)
  const DAY = 24 * 60 * 60 * 1000
  beforeEach(() => vi.useFakeTimers({ now: T0 }))
  afterEach(() => vi.useRealTimers())

  function device(f: typeof fetch, base: { v: AppData | null }, local: AppData) {
    const dev = { local, applied: 0 }
    const s = createSyncer({
      getConfig: () => SERVER,
      getData: () => dev.local,
      applyRemote: (d) => {
        dev.applied++
        dev.local = d
      },
      getBase: () => base.v,
      setBase: (d) => {
        base.v = d
      },
      fetchImpl: f,
    })
    return { dev, s }
  }

  it('is clamped to now and healed on the server once, then a change a minute later pushes normally', async () => {
    const srv = fakeServer(data(1e300))
    const base = { v: null as AppData | null }
    const { dev, s } = device(srv.f, base, createEmptyData())
    await s.pullOnBoot()
    // The adopted copy (updatedAt = now) is not newer than the server's, yet it is pushed: 409 → merge → force.
    expect(srv.posts).toEqual([
      { force: false, status: 409 },
      { force: true, status: 200 },
    ])
    expect(dev.local.updatedAt).toBe(T0 + 1) // merge result: clamped (now) + 1
    expect(srv.stored()?.updatedAt).toBe(T0 + 1)

    vi.setSystemTime(T0 + 60_000)
    dev.local = { ...dev.local, updatedAt: Date.now() }
    await s.flush()
    expect(srv.posts.at(-1)).toEqual({ force: false, status: 200 })
    expect(srv.stored()?.updatedAt).toBe(T0 + 60_000)

    // Next boot: nothing to merge or push.
    const next = device(srv.f, base, dev.local)
    await next.s.pullOnBoot()
    expect(next.dev.applied).toBe(0)
    expect(srv.posts).toHaveLength(3)
  })

  it('a local change that meets a far-future server copy merges it and heals the server', async () => {
    const srv = fakeServer(data(1e300))
    const { dev, s } = device(srv.f, { v: null }, data(T0 - 1000))
    await s.flush()
    expect(srv.posts).toEqual([
      { force: false, status: 409 },
      { force: true, status: 200 },
    ])
    expect(dev.local.updatedAt).toBe(T0 + 1)
    expect(srv.stored()?.updatedAt).toBe(T0 + 1)
  })

  it('a failed force push is not repeated blindly: the next flush merges what the server holds now', async () => {
    const srv = fakeServer(data(1e300))
    const newer = upsertDay(data(T0 + 5000), '2026-11-10', { scaleWeight: 70 }, T0 + 5000)
    let failForce = true
    const f = vi.fn<typeof fetch>(async (url, init) => {
      if (failForce && String(url).endsWith('?force=1')) {
        failForce = false
        srv.put(newer) // meanwhile another device stores a healthy, newer state
        throw new TypeError('Failed to fetch')
      }
      return srv.f(url, init)
    })
    const { dev, s } = device(f, { v: null }, data(T0 - 1000))
    await s.flush()
    expect(srv.posts).toEqual([{ force: false, status: 409 }])

    await s.flush()
    expect(srv.posts.slice(1)).toEqual([
      { force: false, status: 409 },
      { force: false, status: 200 },
    ])
    expect(srv.stored()?.days['2026-11-10']?.scaleWeight).toBe(70)
    expect(dev.local.days['2026-11-10']?.scaleWeight).toBe(70)
  })

  it('two devices healing at about the same time converge (the second merges normally, no force)', async () => {
    const srv = fakeServer(data(1e300))
    const stale = JSON.stringify(srv.stored())
    // B read the far-future copy before A healed the server.
    let bFirstGet = true
    const fB = vi.fn<typeof fetch>(async (url, init) => {
      if (init?.method !== 'POST' && bFirstGet) {
        bFirstGet = false
        return new Response(stale, { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      return srv.f(url, init)
    })
    const a = device(srv.f, { v: null }, createEmptyData())
    const b = device(fB, { v: null }, createEmptyData())
    vi.setSystemTime(T0 + 500)
    await a.s.pullOnBoot()
    vi.setSystemTime(T0) // B's clock is a little behind A's
    await b.s.pullOnBoot()
    expect(srv.posts).toEqual([
      { force: false, status: 409 }, // A
      { force: true, status: 200 }, // A heals
      { force: false, status: 409 }, // B meets A's healed copy
      { force: false, status: 200 }, // B pushes the normal merge
    ])
    expect(srv.stored()?.updatedAt).toBe(b.dev.local.updatedAt)
    expect(srv.stored()?.updatedAt).toBeLessThan(T0 + DAY)
  })
})
