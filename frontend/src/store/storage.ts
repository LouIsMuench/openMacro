import { del, get, set } from 'idb-keyval'
import { createJSONStorage, type PersistStorage, type StateStorage, type StorageValue } from 'zustand/middleware'

export const STORAGE_KEY = 'openmacro_state_v1'

/** Zustand `StateStorage` adapter backed by IndexedDB (idb-keyval default store). */
export const idbStorage: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: (name, value) => set(name, value),
  removeItem: (name) => del(name),
}

export interface BatchedStorage<S> extends PersistStorage<S, Promise<void>> {
  /** Writes a pending state now (no-op when nothing is pending). */
  flush(): Promise<void>
}

/**
 * Persist storage that serializes and writes the state at most once per `delayMs`. The whole state is
 * several MB with real data, so writing it on every keystroke, swipe or stepper tap is wasteful.
 *
 * - A change after a quiet period is written at once (a single tap is safe even if the app is closed
 *   right afterwards — writes started during unload are not reliably finished by browsers).
 * - Further changes within `delayMs` are collected and written once at the end (last state wins).
 * - A pending write is flushed immediately when the page is hidden or unloaded.
 */
export function batchedJSONStorage<S>(
  getStorage: () => StateStorage,
  { delayMs = 300, win = globalThis as Partial<Pick<Window, 'addEventListener'>>, doc = globalThis.document as Document | undefined } = {},
): BatchedStorage<S> {
  const inner = createJSONStorage<S>(getStorage)!
  let pending: { name: string; value: StorageValue<S> } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastWrite = Number.NEGATIVE_INFINITY
  let written: { promise: Promise<void>; resolve: () => void; reject: (e: unknown) => void } | null = null

  const flush = async () => {
    clearTimeout(timer)
    timer = undefined
    const job = pending
    const done = written
    pending = null
    written = null
    if (!job) return
    lastWrite = Date.now()
    try {
      await inner.setItem(job.name, job.value)
      done?.resolve()
    } catch (e) {
      done?.reject(e)
      throw e
    }
  }
  const flushQuietly = () => void flush().catch((e) => console.error('Saving to IndexedDB failed', e))

  win.addEventListener?.('pagehide', flushQuietly)
  doc?.addEventListener?.('visibilitychange', () => {
    if (doc.visibilityState === 'hidden') flushQuietly()
  })

  return {
    getItem: (name) => inner.getItem(name),
    setItem: (name, value) => {
      pending = { name, value }
      if (!written) {
        let resolve!: () => void
        let reject!: (e: unknown) => void
        const promise = new Promise<void>((res, rej) => {
          resolve = res
          reject = rej
        })
        promise.catch(() => {}) // callers may ignore it; errors are logged by flushQuietly
        written = { promise, resolve, reject }
      }
      const promise = written.promise
      if (timer === undefined) {
        const wait = lastWrite + delayMs - Date.now()
        if (wait <= 0) flushQuietly()
        else timer = setTimeout(flushQuietly, wait)
      }
      return promise
    },
    removeItem: async (name) => {
      clearTimeout(timer)
      timer = undefined
      pending = null
      written?.resolve()
      written = null
      await inner.removeItem(name)
    },
    flush,
  }
}

/** Asks the browser not to evict our IndexedDB under storage pressure. Never throws. */
export async function requestPersistentStorage(nav: Pick<Navigator, 'storage'> | undefined = globalThis.navigator): Promise<boolean> {
  try {
    if (!nav?.storage?.persist) return false
    if (await nav.storage.persisted?.()) return true
    return await nav.storage.persist()
  } catch {
    return false
  }
}
