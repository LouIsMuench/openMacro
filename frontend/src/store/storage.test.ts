import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StateStorage } from 'zustand/middleware'
import { clearErrorLog, useErrorLog } from './errorLog'
import { batchedJSONStorage, pruneAsideCopies } from './storage'
import { useUI } from './useUI'
import { createAppStore, whenHydrated } from './useStore'

function memory() {
  const map = new Map<string, string>()
  const setItem = vi.fn((name: string, value: string) => void map.set(name, value))
  const storage: StateStorage = { getItem: (n) => map.get(n) ?? null, setItem, removeItem: (n) => void map.delete(n) }
  return { map, setItem, storage }
}

/** Minimal window/document stand-ins whose events the test fires by hand. */
function page() {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState })
  return { win, doc: doc as unknown as Document & { visibilityState: DocumentVisibilityState } }
}

afterEach(() => vi.useRealTimers())

describe('batchedJSONStorage', () => {
  it('writes a single change at once, then collects a burst into one write with the last state', async () => {
    vi.useFakeTimers()
    const m = memory()
    const { win, doc } = page()
    const s = batchedJSONStorage<{ n: number }>(() => m.storage, { delayMs: 300, win, doc })
    void s.setItem('k', { state: { n: 0 }, version: 1 })
    expect(m.setItem).toHaveBeenCalledOnce() // after a quiet period: no delay

    for (let n = 1; n <= 10; n++) void s.setItem('k', { state: { n }, version: 1 })
    expect(m.setItem).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(299)
    expect(m.setItem).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1)
    expect(m.setItem).toHaveBeenCalledTimes(2) // 10 quick changes → 1 write
    expect(JSON.parse(m.map.get('k')!)).toEqual({ state: { n: 10 }, version: 1 })
  })

  it('writes a pending batch at once when the page is hidden or unloaded', async () => {
    vi.useFakeTimers()
    const m = memory()
    const { win, doc } = page()
    const s = batchedJSONStorage<{ n: number }>(() => m.storage, { delayMs: 300, win, doc })
    void s.setItem('k', { state: { n: 0 } })
    expect(m.setItem).toHaveBeenCalledTimes(1)

    void s.setItem('k', { state: { n: 1 } })
    win.dispatchEvent(new Event('pagehide'))
    expect(m.setItem).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(10)
    void s.setItem('k', { state: { n: 2 } })
    doc.dispatchEvent(new Event('visibilitychange')) // still visible → nothing
    expect(m.setItem).toHaveBeenCalledTimes(2)
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(m.setItem).toHaveBeenCalledTimes(3)
    expect(JSON.parse(m.map.get('k')!).state.n).toBe(2)

    await vi.runAllTimersAsync() // nothing left to write
    expect(m.setItem).toHaveBeenCalledTimes(3)
  })

  it('a failed write reaches the user and the error log, not just the console', async () => {
    await clearErrorLog()
    useUI.setState({ toast: null })
    const m = memory()
    m.setItem.mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const s = batchedJSONStorage<{ n: number }>(() => m.storage, { delayMs: 5, win: new EventTarget(), doc: undefined })
    await s.setItem('k', { state: { n: 1 } }).catch(() => {})
    await vi.waitFor(() => expect(useUI.getState().toast?.text).toBe('Could not save on this device'))
    expect(useErrorLog.getState().entries.at(-1)?.message).toContain('QuotaExceededError')
  })

  it('setItem resolves once its batch is written; flush with nothing pending is a no-op', async () => {
    const m = memory()
    const s = batchedJSONStorage<{ n: number }>(() => m.storage, { delayMs: 5, win: new EventTarget(), doc: undefined })
    await s.flush()
    expect(m.setItem).not.toHaveBeenCalled()
    await s.setItem('k', { state: { n: 3 } })
    await s.setItem('k', { state: { n: 4 } }) // within the window → waits for the batch
    expect(JSON.parse(m.map.get('k')!).state.n).toBe(4)
  })
})

describe('store persistence is batched', () => {
  it('many small changes → one write; imports and restores are written immediately', async () => {
    const m = memory()
    const store = createAppStore(m.storage)
    await whenHydrated(store)
    m.setItem.mockClear()

    store.getState().completeOnboarding({
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'moderate',
      goalRatePctPerWeek: 0,
      date: '2026-11-04',
    })
    await Promise.resolve()
    expect(m.setItem).toHaveBeenCalledOnce() // whole-data replacement: no waiting

    vi.useFakeTimers()
    for (let i = 0; i < 10; i++) store.getState().logDay('2026-11-05', { steps: 8000 + i })
    expect(m.setItem).toHaveBeenCalledOnce() // still inside the window of the onboarding write
    await vi.runAllTimersAsync()
    expect(m.setItem).toHaveBeenCalledTimes(2)
    expect(JSON.parse(m.map.get('openmacro_state_v1')!).state.days['2026-11-05'].steps).toBe(8009)

    await vi.advanceTimersByTimeAsync(1000) // quiet period
    store.getState().logDay('2026-11-06', { steps: 5000 })
    store.getState().logDay('2026-11-07', { steps: 6000 })
    await store.flushPersist()
    expect(m.setItem).toHaveBeenCalledTimes(4) // leading write + the flushed rest
    expect(JSON.parse(m.map.get('openmacro_state_v1')!).state.days['2026-11-07'].steps).toBe(6000)
  })
})

describe('pruneAsideCopies', () => {
  const listable = () => {
    const m = memory()
    return { ...m, storage: { ...m.storage, listKeys: async () => [...m.map.keys()] } }
  }

  it('keeps the newest copies and deletes the older ones', async () => {
    const { map, storage } = listable()
    for (const t of [500, 100, 900, 300, 700]) map.set(`k.corrupt.${t}`, `state ${t}`)
    map.set('k', 'the state itself')
    map.set('k.corrupt', 'a copy from an older app version')
    map.set('other.corrupt.999', 'another key’s copy')

    await pruneAsideCopies(storage, 'k')
    expect([...map.keys()].sort()).toEqual(['k', 'k.corrupt', 'k.corrupt.500', 'k.corrupt.700', 'k.corrupt.900', 'other.corrupt.999'])
  })

  it('does nothing when there are no more than the newest few, and nothing without listKeys', async () => {
    const { map, storage } = listable()
    map.set('k.corrupt.1', 'one')
    map.set('k.corrupt.2', 'two')
    await pruneAsideCopies(storage, 'k')
    expect([...map.keys()]).toEqual(['k.corrupt.1', 'k.corrupt.2'])

    const plain = memory()
    plain.map.set('k.corrupt.1', 'one')
    await pruneAsideCopies(plain.storage, 'k')
    expect([...plain.map.keys()]).toEqual(['k.corrupt.1'])
  })

  it('a storage that cannot delete keeps what it has (the data is already safe)', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { map, storage } = listable()
    for (const t of [1, 2, 3, 4]) map.set(`k.corrupt.${t}`, `state ${t}`)
    await pruneAsideCopies({ ...storage, removeItem: () => Promise.reject(new Error('read-only')) }, 'k')
    expect(map.size).toBe(4)
    expect(errors).toHaveBeenCalled()
    errors.mockRestore()
  })
})
